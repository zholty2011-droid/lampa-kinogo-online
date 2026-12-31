(function () {
  'use strict';

  if (typeof window !== 'undefined' && window.plugin_kinogo_online_ready) {
    return;
  }
  if (typeof window !== 'undefined') {
    window.plugin_kinogo_online_ready = true;
  }

  var PLUGIN_ID = 'kinogo_online';
  var PLUGIN_NAME = 'KinoGo';
  var PLUGIN_VERSION = '1.2.1';
  function kgoLayerUpdate() { try { if (window.Lampa && Lampa.Layer && typeof Lampa.Layer.update === 'function') Lampa.Layer.update(); } catch (e) {} }

  var STORAGE_CATALOG_MODE_KEY = 'kinogo_online_catalog_mode';
  var STORAGE_MIRROR_KEY = 'kinogo_online_mirror';
  var STORAGE_EMBED_HOST_KEY = 'kinogo_online_embed_host';
  var STORAGE_PROXY_KEY = 'kinogo_online_proxy';
  var STORAGE_PLAYER_MODE_KEY = 'kinogo_online_player_mode_v2';

  var STORAGE_AD_FILTER_KEY = 'kinogo_online_ad_filter';

  var DEFAULT_MIRROR = 'https://kinogo.online';
  var DEFAULT_EMBED_HOST = 'https://api.datavex.ws';
  var DEFAULT_CATALOG_MODE = 'tmdb';
  var DEFAULT_PLAYER_MODE = 'hlsjs';

  function kgoDateAgo(days) {
    var d = new Date(new Date().getTime() - days * 86400000);
    var m = d.getMonth() + 1, dd = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (dd < 10 ? '0' : '') + dd;
  }
  var KGO_MOVIE_F = '\x26vote_count.gte=100\x26primary_release_date.lte=' + kgoDateAgo(60);
  var KGO_TV_F = '\x26vote_count.gte=200\x26without_genres=10763,10764,10767\x26first_air_date.lte=' + kgoDateAgo(30);
  var CATEGORIES = [
    { id: 'new', title: 'Новинки', kinogoPath: '/novinki/', tmdbPath: 'discover/movie?sort_by=popularity.desc' + KGO_MOVIE_F + '\x26primary_release_date.gte=' + kgoDateAgo(365) },
    { id: 'films', title: 'Фильмы', kinogoPath: '/filmy/', tmdbPath: 'discover/movie?sort_by=popularity.desc' + KGO_MOVIE_F },
    { id: 'series', title: 'Сериалы', kinogoPath: '/serialy/', tmdbPath: 'discover/tv?sort_by=popularity.desc' + KGO_TV_F },
    { id: 'cartoons', title: 'Мультфильмы', kinogoPath: '/multfilmy/', tmdbPath: 'discover/movie?with_genres=16\x26sort_by=popularity.desc' + KGO_MOVIE_F },
    { id: 'anime', title: 'Аниме', kinogoPath: '/anime/', tmdbPath: 'discover/tv?with_genres=16\x26with_original_language=ja\x26sort_by=popularity.desc' + KGO_TV_F }
  ];

  var ICON_SVG =
    '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
    '<rect x="2.5" y="4" width="19" height="16" rx="2.5" stroke="currentColor" stroke-width="1.8"/>' +
    '<path d="M9.5 8.5L16 12L9.5 15.5V8.5Z" fill="currentColor"/>' +
    '</svg>';

  // ---------------------------------------------------------------------------
  // Pure Helpers (strict ES5, shared with Node verification tests)
  // ---------------------------------------------------------------------------

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '\x26amp;')
      .replace(/</g, '\x26lt;')
      .replace(/>/g, '\x26gt;')
      .replace(/"/g, '\x26quot;')
      .replace(/'/g, '\x26#39;');
  }

  function decodeHtmlEntities(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/\x26nbsp;/gi, ' ')
      .replace(/\x26quot;/gi, '"')
      .replace(/\x26#039;|\x26#39;|\x26apos;/gi, "'")
      .replace(/\x26laquo;/gi, '«')
      .replace(/\x26raquo;/gi, '»')
      .replace(/\x26mdash;/gi, '—')
      .replace(/\x26ndash;/gi, '–')
      .replace(/\x26hellip;/gi, '…')
      .replace(/\x26lt;/gi, '<')
      .replace(/\x26gt;/gi, '>')
      .replace(/\x26amp;/gi, '&')
      .replace(/&#(\d+);/g, function (_, num) {
        var code = parseInt(num, 10);
        return isNaN(code) ? '' : String.fromCharCode(code);
      })
      .replace(/&#x([0-9a-f]+);/gi, function (_, hex) {
        var code = parseInt(hex, 16);
        return isNaN(code) ? '' : String.fromCharCode(code);
      });
  }

  function stripTags(html) {
    if (!html) return '';
    return decodeHtmlEntities(String(html).replace(/<[^>]*>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeBaseUrl(url, fallback) {
    var u = String(url || '').trim();
    if (!u) return fallback;
    if (u.indexOf('http://') !== 0 && u.indexOf('https://') !== 0) {
      u = 'https://' + u;
    }
    return u.replace(/\/+$/, '');
  }

  function resolveUrl(url, baseUrl) {
    if (!url) return '';
    var u = String(url).trim();
    var base = normalizeBaseUrl(baseUrl, DEFAULT_MIRROR);
    if (u.indexOf('http://') === 0 || u.indexOf('https://') === 0) return u;
    if (u.indexOf('//') === 0) return 'https:' + u;
    if (u.charAt(0) !== '/') u = '/' + u;
    return base + u;
  }

  function applyProxyUrl(rawUrl, proxyPrefix) {
    var p = String(proxyPrefix || '').trim();
    if (!p) return rawUrl;
    if (p.indexOf('{url}') !== -1) {
      return p.replace(/\{url\}/g, encodeURIComponent(rawUrl));
    }
    return p + encodeURIComponent(rawUrl);
  }

  function isCloudflareChallenge(html) {
    if (typeof html !== 'string') return false;
    return (
      html.indexOf('<title>Just a moment...</title>') !== -1 ||
      html.indexOf('challenges.cloudflare.com') !== -1 ||
      html.indexOf('cf-browser-verification') !== -1
    );
  }

  function extractBalancedJson(text, startIndex, openChar, closeChar) {
    if (!text || startIndex < 0 || startIndex >= text.length) return '';
    var depth = 0;
    var inStr = false;
    var esc = false;
    for (var i = startIndex; i < text.length; i++) {
      var ch = text.charAt(i);
      if (inStr) {
        if (esc) {
          esc = false;
        } else if (ch === '\\') {
          esc = true;
        } else if (ch === '"') {
          inStr = false;
        }
      } else {
        if (ch === '"') {
          inStr = true;
        } else if (ch === openChar) {
          depth++;
        } else if (ch === closeChar) {
          depth--;
          if (depth === 0) {
            return text.slice(startIndex, i + 1);
          }
        }
      }
    }
    return '';
  }

  function parseSubtitlesList(ccArray) {
    var subs = [];
    if (!ccArray || Object.prototype.toString.call(ccArray) !== '[object Array]') return subs;
    for (var i = 0; i < ccArray.length; i++) {
      var item = ccArray[i];
      if (!item || !item.url) continue;
      subs.push({
        label: String(item.name || item.label || ('Субтитры ' + (i + 1))),
        url: String(item.url)
      });
    }
    return subs;
  }

  function parseAudioNames(audioObj) {
    if (!audioObj || !audioObj.names || Object.prototype.toString.call(audioObj.names) !== '[object Array]') {
      return [];
    }
    var out = [];
    var order = audioObj.order && Object.prototype.toString.call(audioObj.order) === '[object Array]'
      ? audioObj.order
      : null;
    if (order && order.length) {
      for (var i = 0; i < order.length; i++) {
        var idx = order[i];
        if (audioObj.names[idx]) out.push(String(audioObj.names[idx]));
      }
    }
    if (!out.length) {
      for (var j = 0; j < audioObj.names.length; j++) {
        if (audioObj.names[j]) out.push(String(audioObj.names[j]));
      }
    }
    return out;
  }

  // Parse api.datavex.ws (KinoGo Player 1 / Collaps) embed HTML
  function parseEmbedHtml(html) {
    var result = {
      ok: false,
      blocked: false,
      isSeries: false,
      title: '',
      id: '',
      hls: '',
      audio: [],
      subtitles: [],
      seasons: []
    };

    if (!html || typeof html !== 'string') return result;

    var geoM = html.match(/недоступно для вашего региона:?\s*([A-Z]{2})?/i);
    if (geoM && html.indexOf('hls:') === -1 && html.indexOf('seasons:') === -1) {
      result.geo = geoM[1] || '?';
      return result;
    }

    if (/blocked\s*:\s*true/i.test(html) && html.indexOf('seasons:') === -1 && html.indexOf('hls:') === -1) {
      result.blocked = true;
      return result;
    }

    var titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (titleMatch) result.title = stripTags(titleMatch[1]);

    var idMatch = html.match(/franchiseID\s*=\s*(\d+)/) || html.match(/\bid\s*:\s*(\d+)/);
    if (idMatch) result.id = idMatch[1];

    // Check for series playlist: seasons: [...]
    var seasonsKeyIdx = html.indexOf('seasons:');
    if (seasonsKeyIdx !== -1) {
      var arrStart = html.indexOf('[', seasonsKeyIdx);
      var rawSeasons = extractBalancedJson(html, arrStart, '[', ']');
      if (rawSeasons) {
        try {
          var parsedSeasons = JSON.parse(rawSeasons);
          if (parsedSeasons && parsedSeasons.length) {
            result.isSeries = true;
            // Sort seasons ascending (1, 2, 3...)
            parsedSeasons.sort(function (a, b) {
              return (parseInt(a.season, 10) || 0) - (parseInt(b.season, 10) || 0);
            });
            for (var s = 0; s < parsedSeasons.length; s++) {
              var sObj = parsedSeasons[s];
              if (!sObj || !sObj.episodes || !sObj.episodes.length) continue;
              var eps = [];
              for (var e = 0; e < sObj.episodes.length; e++) {
                var ep = sObj.episodes[e];
                if (!ep || !ep.hls) continue;
                eps.push({
                  season: String(sObj.season),
                  episode: String(ep.episode),
                  id: ep.id ? String(ep.id) : (sObj.season + '_' + ep.episode),
                  title: ep.title ? String(ep.title) : ('Серия ' + ep.episode),
                  hls: String(ep.hls),
                  audio: parseAudioNames(ep.audio),
                  subtitles: parseSubtitlesList(ep.cc),
                  duration: ep.duration ? parseInt(ep.duration, 10) : 0
                });
              }
              if (eps.length) {
                result.seasons.push({
                  season: String(sObj.season),
                  title: 'Сезон ' + sObj.season,
                  episodes: eps
                });
              }
            }
            if (result.seasons.length) {
              result.ok = true;
              return result;
            }
          }
        } catch (err) {
          // fall through to movie parser
        }
      }
    }

    // Movie source: { hls: "...", audio: {...}, cc: [...] }
    var hlsMatch = html.match(/\bhls\s*:\s*"([^"]+)"/);
    if (hlsMatch && hlsMatch[1]) {
      result.hls = hlsMatch[1].replace(/\\\//g, '/');
      result.ok = true;

      var hlsPos = html.indexOf(hlsMatch[0]);
      var audioIdx = html.indexOf('audio:', hlsPos);
      if (audioIdx !== -1) {
        var aStart = html.indexOf('{', audioIdx);
        var rawAudio = extractBalancedJson(html, aStart, '{', '}');
        if (rawAudio) {
          try {
            result.audio = parseAudioNames(JSON.parse(rawAudio));
          } catch (e1) {}
        }
      }

      var ccIdx = html.indexOf('cc:', hlsPos);
      if (ccIdx !== -1) {
        var cStart = html.indexOf('[', ccIdx);
        var rawCc = extractBalancedJson(html, cStart, '[', ']');
        if (rawCc) {
          try {
            result.subtitles = parseSubtitlesList(JSON.parse(rawCc));
          } catch (e2) {}
        }
      }
    }

    return result;
  }

  // Parse kinogo.online catalog / search HTML
  function parseKinogoCatalogHtml(html, baseUrl) {
    var items = [];
    var hasNext = false;
    var base = normalizeBaseUrl(baseUrl, DEFAULT_MIRROR);
    if (!html || typeof html !== 'string') return { items: items, hasNext: hasNext };

    var chunks = html.split(/<div class="shortstoryHeader\b/i);
    for (var i = 1; i < chunks.length; i++) {
      var chunk = chunks[i];
      var linkMatch = chunk.match(/<h2[^>]*>[\s\S]*?<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
      if (!linkMatch) continue;
      var url = resolveUrl(decodeHtmlEntities(linkMatch[1]), base);
      var rawTitle = stripTags(linkMatch[2]);
      if (!rawTitle) continue;

      var yearMatch = rawTitle.match(/\((19\d{2}|20\d{2})\)/);
      var year = yearMatch ? yearMatch[1] : '';
      var title = rawTitle.replace(/\s*\((?:19|20)\d{2}\)\s*$/, '').trim();

      var imgMatch =
        chunk.match(/<div class="sPoster"[\s\S]{0,600}?data-src=["']([^"']+)["']/i) ||
        chunk.match(/<div class="sPoster"[\s\S]{0,600}?src=["'](?!data:)([^"']+)["']/i);
      var poster = imgMatch ? resolveUrl(decodeHtmlEntities(imgMatch[1]), base) : '';

      var kpMatch = chunk.match(/КП:\s*([0-9.]+)/i);
      var imdbMatch = chunk.match(/IMDb:\s*([0-9.]+)/i);
      var rating = kpMatch ? ('КП ' + kpMatch[1]) : (imdbMatch ? ('IMDb ' + imdbMatch[1]) : '');

      var isSeries = /\/serialy\//i.test(url) || /сезон/i.test(rawTitle);

      items.push({
        source: 'kinogo',
        url: url,
        title: title,
        year: year,
        poster: poster,
        rating: rating,
        isSeries: isSeries
      });
    }

    if (/class=["'][^"']*navigation[^"']*["'][\s\S]{0,2000}Следующая|\/page\/\d+\//i.test(html)) {
      hasNext = true;
    }

    return { items: items, hasNext: hasNext };
  }

  // Parse kinogo.online detail page HTML to extract api.datavex.ws embed URL
  function parseKinogoDetailHtml(html, pageUrl, baseUrl) {
    var base = normalizeBaseUrl(baseUrl, DEFAULT_MIRROR);
    var detail = {
      title: '',
      poster: '',
      description: '',
      year: '',
      embedUrl: '',
      pageUrl: pageUrl || ''
    };
    if (!html || typeof html !== 'string') return detail;

    var h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (h1) detail.title = stripTags(h1[1]);

    var pMatch =
      html.match(/<div class="fullimg"[\s\S]{0,500}?(?:data-src|src)=["'](?!data:)([^"']+)["']/i) ||
      html.match(/property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    if (pMatch) detail.poster = resolveUrl(decodeHtmlEntities(pMatch[1]), base);

    var dMatch = html.match(/property=["']og:description["'][^>]+content=["']([^"']+)["']/i);
    if (dMatch) detail.description = decodeHtmlEntities(dMatch[1]);

    var yMatch = detail.title.match(/\((19\d{2}|20\d{2})\)/);
    if (yMatch) detail.year = yMatch[1];

    // Prefer Плеер 1 (api.datavex.ws / Collaps)
    var dvMatch = html.match(/data-src=["'](https?:\/\/api\.datavex\.ws\/embed\/[^"']+)["']/i);
    if (dvMatch) {
      detail.embedUrl = decodeHtmlEntities(dvMatch[1]);
    }

    return detail;
  }

  function buildEmbedUrl(opts) {
    var host = normalizeBaseUrl(opts.embedHost, DEFAULT_EMBED_HOST);
    if (opts.embedUrl) return opts.embedUrl;
    if (opts.imdbId) {
      var cleanImdb = String(opts.imdbId).trim();
      if (cleanImdb.indexOf('tt') !== 0 && /^\d+$/.test(cleanImdb)) {
        cleanImdb = 'tt' + cleanImdb;
      }
      return host + '/embed/imdb/' + encodeURIComponent(cleanImdb);
    }
    if (opts.kpId) {
      return host + '/embed/kp/' + encodeURIComponent(String(opts.kpId).trim());
    }
    if (opts.movieId) {
      return host + '/embed/movie/' + encodeURIComponent(String(opts.movieId).trim());
    }
    return '';
  }

  // Шаблон пути сегмента: папка как есть, цифры и хеши в имени файла заменены.
  // Хост не учитываем: балансер может раздавать один фильм с разных CDN.
  function segmentPattern(uri) {
    var path = String(uri).split(/[?#]/)[0].replace(/^(?:https?:)?\/\/[^\/]+/i, '');
    var cut = path.lastIndexOf('/') + 1;
    return path.slice(0, cut) + path.slice(cut).replace(/[0-9a-f]{8,}/gi, '#').replace(/\d+/g, '#');
  }

  // Вырезает рекламные вставки из медиа-плейлиста HLS. Режимы:
  //   normal - куски, отделённые DISCONTINUITY и лежащие не там, где фильм, и CUE-OUT..CUE-IN
  //   strict - плюс любые короткие куски между двумя DISCONTINUITY
  // Если плейлист непонятный, возвращает его без изменений.
  function filterHlsAds(text, mode) {
    var res = { text: text, removed: 0, seconds: 0 };
    if (mode === 'off' || typeof text !== 'string') return res;
    if (text.indexOf('#EXTINF') === -1 || text.indexOf('#EXT-X-ENDLIST') === -1) return res;

    var MAX_AD = 180;
    var lines = text.split(/\r?\n/);
    var header = [], segs = [], tags = [];
    var map = '', key = '', dur = 0, disc = false, cue = false, group = 0, i, g, sg;

    for (i = 0; i < lines.length; i++) {
      var ln = lines[i].trim();
      if (!ln || ln === '#EXT-X-ENDLIST') continue;
      if (ln.charAt(0) !== '#') {
        if (disc && segs.length) group++;
        segs.push({ uri: ln, tags: tags, dur: dur, disc: disc, cue: cue, map: map, key: key, group: group, pat: segmentPattern(ln) });
        tags = []; dur = 0; disc = false;
      } else if (ln.indexOf('#EXTINF') === 0) {
        dur = parseFloat(ln.slice(8)) || 0;
        tags.push(ln);
      } else if (ln === '#EXT-X-DISCONTINUITY') {
        disc = true;
      } else if (ln.indexOf('#EXT-X-MAP') === 0) {
        map = ln;
      } else if (ln.indexOf('#EXT-X-KEY') === 0) {
        // Без явного IV ключ зависит от номера сегмента, сдвигать номера нельзя
        if (ln.indexOf('METHOD=NONE') === -1 && !/[:,]IV=/.test(ln)) return res;
        key = ln;
      } else if (ln.indexOf('#EXT-X-CUE-OUT') === 0) {
        cue = true;
      } else if (ln.indexOf('#EXT-X-CUE-IN') === 0) {
        cue = false;
      } else if (/^#EXT(?:M3U|-X-(?:VERSION|TARGETDURATION|MEDIA-SEQUENCE|DISCONTINUITY-SEQUENCE|PLAYLIST-TYPE|INDEPENDENT-SEGMENTS|START|ALLOW-CACHE))/.test(ln)) {
        header.push(ln);
      } else {
        tags.push(ln);
      }
    }
    if (!segs.length) return res;

    var total = 0, byPat = {}, main = '', groups = [];
    for (i = 0; i < segs.length; i++) {
      sg = segs[i];
      total += sg.dur;
      byPat[sg.pat] = (byPat[sg.pat] || 0) + sg.dur;
      if (!main || byPat[sg.pat] > byPat[main]) main = sg.pat;
    }
    for (i = 0; i < segs.length; i++) {
      sg = segs[i];
      g = groups[sg.group] || (groups[sg.group] = { dur: 0, own: false });
      g.dur += sg.dur;
      if (sg.pat === main) g.own = true;
    }
    var mainKnown = byPat[main] >= total * 0.8;

    // Краткое устройство потока для диагностики: где начинаются куски и сколько длятся
    var at = 0, parts = [], pats = 0;
    for (i = 0; i < groups.length; i++) {
      if (i < 5) parts.push(Math.round(at) + '+' + Math.round(groups[i].dur) + (groups[i].own ? '' : '*'));
      at += groups[i].dur;
    }
    for (i in byPat) pats++;
    res.info = 'сегментов ' + segs.length + ', кусков ' + groups.length + ', путей ' + pats + ' [' + parts.join(' ') + ']';

    var cutSec = 0, cutCount = 0;
    for (i = 0; i < segs.length; i++) {
      sg = segs[i];
      g = groups[sg.group];
      var foreign = mainKnown && !g.own && g.dur <= MAX_AD;
      var inner = mode === 'strict' && sg.group > 0 && sg.group < groups.length - 1 && g.dur <= MAX_AD;
      sg.cut = sg.cue || foreign || inner;
      if (sg.cut) { cutSec += sg.dur; cutCount++; }
    }
    // Слишком много «рекламы» - значит, ошиблись; фильм важнее
    if (!cutCount || cutSec > total * 0.2) return res;

    var out = header.slice(), lastMap = '', lastKey = '', pending = false, started = false;
    for (i = 0; i < segs.length; i++) {
      sg = segs[i];
      if (sg.cut || sg.disc) pending = true;
      if (sg.cut) continue;
      if (pending && started) out.push('#EXT-X-DISCONTINUITY');
      pending = false;
      started = true;
      if (sg.key !== lastKey) { out.push(sg.key); lastKey = sg.key; }
      if (sg.map !== lastMap) { out.push(sg.map); lastMap = sg.map; }
      out = out.concat(sg.tags);
      out.push(sg.uri);
    }
    out.push('#EXT-X-ENDLIST');
    res.text = out.join('\n') + '\n';
    res.removed = cutCount;
    res.seconds = cutSec;
    return res;
  }

  // Export pure helpers when loaded under Node.js for automated testing
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      parseEmbedHtml: parseEmbedHtml,
      parseKinogoCatalogHtml: parseKinogoCatalogHtml,
      parseKinogoDetailHtml: parseKinogoDetailHtml,
      extractBalancedJson: extractBalancedJson,
      buildEmbedUrl: buildEmbedUrl,
      filterHlsAds: filterHlsAds,
      isCloudflareChallenge: isCloudflareChallenge
    };
  }

  if (typeof window === 'undefined' || typeof Lampa === 'undefined') {
    return;
  }

  // ---------------------------------------------------------------------------
  // Storage & Settings
  // ---------------------------------------------------------------------------

  function getCatalogMode() {
    var v = Lampa.Storage.get(STORAGE_CATALOG_MODE_KEY, DEFAULT_CATALOG_MODE);
    return v === 'kinogo' ? 'kinogo' : 'tmdb';
  }

  function getMirror() {
    return normalizeBaseUrl(Lampa.Storage.get(STORAGE_MIRROR_KEY, DEFAULT_MIRROR), DEFAULT_MIRROR);
  }

  function getEmbedHost() {
    return normalizeBaseUrl(Lampa.Storage.get(STORAGE_EMBED_HOST_KEY, DEFAULT_EMBED_HOST), DEFAULT_EMBED_HOST);
  }

  function getProxy() {
    return String(Lampa.Storage.get(STORAGE_PROXY_KEY, '') || '').trim();
  }

  function getPlayerMode() {
    var v = Lampa.Storage.get(STORAGE_PLAYER_MODE_KEY, DEFAULT_PLAYER_MODE);
    return (v === 'auto' || v === 'native') ? v : 'hlsjs';
  }

  function getAdFilterMode() {
    var v = Lampa.Storage.get(STORAGE_AD_FILTER_KEY, 'normal');
    return (v === 'off' || v === 'strict') ? v : 'normal';
  }

  function adFilterLabel(m) {
    if (m === 'off') return 'Выключен';
    if (m === 'strict') return 'Усиленный';
    return 'Обычный';
  }

  // Фильтр работает только для видео, запущенных этим плагином
  var kgoAdActive = false;
  var kgoAdNoticed = false;

  // Lampa создаёт Hls сама, поэтому загрузчик плейлистов подключаем через настройки по умолчанию
  function installAdFilter() {
    var H = window.Hls;
    var cfg = H && H.DefaultConfig;
    if (!cfg || (cfg.pLoader && cfg.pLoader.kgoAdFilter)) return;
    var custom = cfg.pLoader;

    var Loader = function (config) {
      var loader = new (custom || config.loader)(config);
      var load = loader.load;
      loader.load = function (context, conf, callbacks) {
        var cbs = {};
        for (var k in callbacks) cbs[k] = callbacks[k];
        cbs.onSuccess = function (response) {
          if (kgoAdActive && response && typeof response.data === 'string') {
            try {
              var f = filterHlsAds(response.data, getAdFilterMode());
              if (f.removed) {
                response.data = f.text;
                console.log('KinoGo', 'ad filter:', context.type, 'cut', f.removed, 'segments,', Math.round(f.seconds), 'sec');
                if (!kgoAdNoticed) {
                  kgoAdNoticed = true;
                  Lampa.Noty.show(PLUGIN_NAME + ': вырезана реклама, ' + Math.round(f.seconds) + ' сек.');
                }
              } else if (f.info && !kgoAdNoticed) {
                kgoAdNoticed = true;
                console.log('KinoGo', 'ad filter: nothing to cut,', f.info);
                Lampa.Noty.show(PLUGIN_NAME + ': реклама в потоке не найдена. ' + f.info, { time: 10000 });
              }
            } catch (e) {
              console.log('KinoGo', 'ad filter error:', e.message);
            }
          }
          return callbacks.onSuccess.apply(this, arguments);
        };
        return load.call(loader, context, conf, cbs);
      };
      return loader;
    };
    Loader.kgoAdFilter = true;
    cfg.pLoader = Loader;
  }

  function bindAdFilter() {
    Lampa.Player.listener.follow('start', function (data) {
      kgoAdActive = !!(data && data.kinogo_online);
      kgoAdNoticed = false;
      if (kgoAdActive) installAdFilter();
    });
    Lampa.Player.listener.follow('destroy', function () { kgoAdActive = false; });
  }

  function applyPlayerModeOptions(playObj) {
    var mode = getPlayerMode();
    // Во внешний плеер (MX Player, VLC) уходит исходная ссылка с рекламой, поэтому открываем во встроенном
    if (mode !== 'native' && getAdFilterMode() !== 'off') {
      playObj.launch_player = 'lampa';
      mode = 'hlsjs';
    }
    if (mode === 'hlsjs') {
      playObj.hls_type = 'hlsjs';
      playObj.hls_manifest_timeout = 15000;
    } else if (mode === 'native') {
      playObj.hls_type = 'native';
    }
    return playObj;
  }

  function playerModeLabel(m) {
    if (m === 'auto') return 'Авто (Lampa)';
    if (m === 'native') return 'Нативный плеер ТВ';
    return 'HLS.js (рекомендуется для Hisense)';
  }

  function openSettingsMenu(onChanged) {
    var items = [
      {
        title: 'Источник каталога: ' + (getCatalogMode() === 'tmdb' ? 'Авто (TMDB → KinoGo)' : 'kinogo.online (HTML)'),
        subtitle: 'На Hisense TV рекомендуется «Авто (TMDB → KinoGo)» — работает без прокси',
        action: 'catalog_mode'
      },
      {
        title: 'Режим плеера: ' + playerModeLabel(getPlayerMode()),
        subtitle: 'Для Hisense VIDAA рекомендуется «HLS.js»',
        action: 'player_mode'
      },
      {
        title: 'Фильтр рекламы: ' + adFilterLabel(getAdFilterMode()),
        subtitle: 'Вырезает рекламу из видеопотока, во встроенном плеере Lampa. «Выключен» вернёт внешний плеер. Если реклама осталась, включите «Усиленный»',
        action: 'ad_filter'
      },
      {
        title: 'Сервер Плеера 1: ' + getEmbedHost(),
        subtitle: 'Балансер видеопотоков (по умолчанию api.datavex.ws)',
        action: 'embed_host'
      },
      {
        title: 'Зеркало kinogo.online: ' + getMirror(),
        subtitle: 'Используется в режиме каталога kinogo.online',
        action: 'mirror'
      },
      {
        title: 'CORS-прокси: ' + (getProxy() || 'Выключен'),
        subtitle: 'Только для режима kinogo.online HTML (Плеер 1 работает напрямую)',
        action: 'proxy'
      }
    ];

    Lampa.Select.show({
      title: PLUGIN_NAME + ' — Настройки',
      items: items,
      onSelect: function (item) {
        if (item.action === 'catalog_mode') {
          var nextMode = getCatalogMode() === 'tmdb' ? 'kinogo' : 'tmdb';
          Lampa.Storage.set(STORAGE_CATALOG_MODE_KEY, nextMode);
          Lampa.Noty.show(PLUGIN_NAME + ': каталог — ' + (nextMode === 'tmdb' ? 'Авто (TMDB → KinoGo)' : 'kinogo.online'));
          if (onChanged) onChanged();
        } else if (item.action === 'player_mode') {
          var curPm = getPlayerMode();
          var nextPm = curPm === 'hlsjs' ? 'auto' : (curPm === 'auto' ? 'native' : 'hlsjs');
          Lampa.Storage.set(STORAGE_PLAYER_MODE_KEY, nextPm);
          Lampa.Noty.show(PLUGIN_NAME + ': плеер — ' + playerModeLabel(nextPm));
          if (onChanged) onChanged();
        } else if (item.action === 'ad_filter') {
          var curAf = getAdFilterMode();
          var nextAf = curAf === 'normal' ? 'strict' : (curAf === 'strict' ? 'off' : 'normal');
          Lampa.Storage.set(STORAGE_AD_FILTER_KEY, nextAf);
          Lampa.Noty.show(PLUGIN_NAME + ': фильтр рекламы — ' + adFilterLabel(nextAf));
          if (onChanged) onChanged();
        } else if (item.action === 'embed_host') {
          Lampa.Input.edit({
            title: 'Сервер Плеера 1 (например https://api.datavex.ws)',
            value: getEmbedHost(),
            free: true,
            nosave: true
          }, function (val) {
            if (val && String(val).trim()) {
              Lampa.Storage.set(STORAGE_EMBED_HOST_KEY, normalizeBaseUrl(val, DEFAULT_EMBED_HOST));
              if (onChanged) onChanged();
            }
          });
        } else if (item.action === 'mirror') {
          Lampa.Input.edit({
            title: 'Зеркало kinogo.online',
            value: getMirror(),
            free: true,
            nosave: true
          }, function (val) {
            if (val && String(val).trim()) {
              Lampa.Storage.set(STORAGE_MIRROR_KEY, normalizeBaseUrl(val, DEFAULT_MIRROR));
              if (onChanged) onChanged();
            }
          });
        } else if (item.action === 'proxy') {
          Lampa.Input.edit({
            title: 'URL CORS-прокси (пусто = выключить)',
            value: getProxy(),
            free: true,
            nosave: true
          }, function (val) {
            Lampa.Storage.set(STORAGE_PROXY_KEY, String(val || '').trim());
            if (onChanged) onChanged();
          });
        }
      },
      onBack: function () {
        Lampa.Controller.toggle('content');
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Network Helpers
  // ---------------------------------------------------------------------------

  function fetchEmbedDirect(network, embedUrl, onSuccess, onError) {
    network.silent(
      embedUrl,
      function (data) {
        var text = typeof data === 'string' ? data : '';
        if (!text) {
          onError('Пустой ответ от Плеера 1');
          return;
        }
        onSuccess(text);
      },
      function (a, c) {
        var body = (a && typeof a.responseText === 'string') ? a.responseText : '';
        if (body && (/недоступно для вашего региона/i.test(body) || body.indexOf('hls:') !== -1 || body.indexOf('seasons:') !== -1)) {
          onSuccess(body);
          return;
        }
        var st = a ? a.status : 0;
        var msg = (st === 404 || st === 410) ? ('Плеер 1 ответил ' + st + ': релиза нет в базе или он недоступен в вашем регионе')
          : (network.errorDecode ? network.errorDecode(a, c) : 'Не удалось загрузить Плеер 1');
        onError(msg);
      },
      false,
      { dataType: 'text' }
    );
  }

  function fetchKinogoHtml(network, url, onSuccess, onError) {
    var finalUrl = applyProxyUrl(url, getProxy());
    network.silent(
      finalUrl,
      function (data) {
        var text = typeof data === 'string' ? data : '';
        if (isCloudflareChallenge(text)) {
          onError('Cloudflare заблокировал запрос к kinogo.online. В Настройках переключите «Источник каталога» на «Авто (TMDB → KinoGo)».');
          return;
        }
        onSuccess(text);
      },
      function (a, c) {
        var msg = network.errorDecode ? network.errorDecode(a, c) : 'Ошибка сети (CORS/Cloudflare)';
        onError(msg + '. Для Hisense TV используйте режим «Авто (TMDB → KinoGo)» в Настройках.');
      },
      false,
      { dataType: 'text' }
    );
  }

  function fetchTmdbJson(network, endpoint, onSuccess, onError) {
    var sep = endpoint.indexOf('?') === -1 ? '?' : '&';
    var apiKey = (Lampa.TMDB && typeof Lampa.TMDB.key === 'function') ? Lampa.TMDB.key() : '';
    var params = 'language=ru-RU' + (apiKey ? '&api_key=' + encodeURIComponent(apiKey) : '');
    var url = Lampa.TMDB.api(endpoint + sep + params);
    network.silent(
      url,
      function (data) {
        if (typeof data === 'string') {
          try { data = JSON.parse(data); } catch (e) { data = null; }
        }
        if (!data) {
          onError('Пустой ответ TMDB');
          return;
        }
        onSuccess(data);
      },
      function (a, c) {
        var msg = network.errorDecode ? network.errorDecode(a, c) : 'Ошибка TMDB';
        onError(msg);
      }
    );
  }

  function tmdbPoster(path) {
    if (!path) return '';
    if (Lampa.TMDB && typeof Lampa.TMDB.image === 'function') {
      return Lampa.TMDB.image('t/p/w300' + path);
    }
    return 'https://image.tmdb.org/t/p/w300' + path;
  }

  function resolveImdbId(network, movie, onDone) {
    if (!movie) {
      onDone('');
      return;
    }
    if (movie.imdb_id) {
      onDone(String(movie.imdb_id));
      return;
    }
    if (!movie.id) {
      onDone('');
      return;
    }
    var isTv = !!(movie.first_air_date || movie.number_of_seasons || movie.media_type === 'tv' || (movie.name && !movie.title));
    var endpoint = (isTv ? 'tv/' : 'movie/') + movie.id + '/external_ids';
    fetchTmdbJson(
      network,
      endpoint,
      function (data) {
        onDone(data && data.imdb_id ? String(data.imdb_id) : '');
      },
      function () {
        onDone('');
      }
    );
  }

  // ---------------------------------------------------------------------------
  // Styles
  // ---------------------------------------------------------------------------

  function injectStyles() {
    if ($('#kinogo-online-plugin-styles').length) return;
    var css =
      '.kgo-wrap{padding:1.2em 1.5em 2.5em;}' +
      '.kgo-bar{display:flex;flex-wrap:wrap;align-items:center;gap:0.65em;margin-bottom:1em;}' +
      '.kgo-cats{display:flex;flex-wrap:wrap;align-items:center;gap:0.55em;margin-bottom:1.1em;}' +
      '.kgo-btn{padding:0.55em 1.05em;border-radius:0.5em;background:rgba(255,255,255,0.1);color:#fff;font-size:1.05em;cursor:pointer;transition:transform 0.15s,background 0.15s;}' +
      '.kgo-btn.active{background:rgba(46,160,67,0.5);border:1px solid rgba(255,255,255,0.35);}' +
      '.kgo-btn.focus{background:#fff;color:#000;transform:scale(1.03);}' +
      '.kgo-status{margin-left:auto;opacity:0.75;font-size:0.95em;}' +
      '.kgo-grid{display:flex;flex-wrap:wrap;margin:-0.6em;}' +
      '.kgo-card{width:20%;padding:0.6em;box-sizing:border-box;cursor:pointer;}' +
      '@media (max-width:1200px){.kgo-card{width:25%;}}' +
      '@media (max-width:800px){.kgo-card{width:33.333%;}}' +
      '.kgo-card-inner{border-radius:0.6em;overflow:hidden;background:rgba(255,255,255,0.06);transition:transform 0.18s,box-shadow 0.18s;}' +
      '.kgo-card.focus .kgo-card-inner{transform:scale(1.04);box-shadow:0 0 0 0.2em #fff;}' +
      '.kgo-poster-box{position:relative;padding-bottom:145%;background:rgba(255,255,255,0.08);overflow:hidden;}' +
      '.kgo-poster-box img{position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;}' +
      '.kgo-badge{position:absolute;top:0.5em;right:0.5em;padding:0.2em 0.5em;border-radius:0.35em;background:rgba(0,0,0,0.78);color:#fff;font-size:0.8em;}' +
      '.kgo-badge-left{right:auto;left:0.5em;background:rgba(46,160,67,0.88);}' +
      '.kgo-card-meta{padding:0.65em 0.7em 0.8em;}' +
      '.kgo-card-title{font-size:1.0em;font-weight:600;line-height:1.25;max-height:2.5em;overflow:hidden;}' +
      '.kgo-card-sub{font-size:0.82em;opacity:0.7;margin-top:0.3em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
      '.kgo-more-wrap{margin-top:1.4em;text-align:center;}' +
      '.kgo-empty{padding:2em 1em;text-align:center;opacity:0.82;font-size:1.1em;line-height:1.5;}' +
      '.kgo-detail-head{display:flex;gap:1.3em;margin-bottom:1.3em;align-items:flex-start;}' +
      '.kgo-detail-poster{width:11em;flex-shrink:0;border-radius:0.6em;overflow:hidden;background:rgba(255,255,255,0.08);}' +
      '.kgo-detail-poster img{width:100%;display:block;}' +
      '.kgo-detail-info{flex:1;min-width:0;}' +
      '.kgo-detail-title{font-size:1.6em;font-weight:700;margin-bottom:0.35em;}' +
      '.kgo-detail-meta{opacity:0.8;font-size:0.95em;margin-bottom:0.6em;line-height:1.4;}' +
      '.kgo-detail-desc{opacity:0.85;font-size:0.95em;line-height:1.45;max-height:6em;overflow:hidden;}' +
      '.kgo-seasons{display:flex;flex-wrap:wrap;gap:0.55em;margin-bottom:1em;}' +
      '.kgo-episodes{display:flex;flex-direction:column;gap:0.55em;}' +
      '.kgo-ep{display:flex;align-items:center;justify-content:space-between;padding:0.8em 1.05em;border-radius:0.55em;background:rgba(255,255,255,0.08);cursor:pointer;transition:transform 0.15s,background 0.15s;}' +
      '.kgo-ep.focus{background:#fff;color:#000;transform:scale(1.01);}' +
      '.kgo-ep-main{flex:1;min-width:0;padding-right:1em;}' +
      '.kgo-ep-title{font-size:1.08em;font-weight:600;}' +
      '.kgo-ep-sub{font-size:0.85em;opacity:0.75;margin-top:0.2em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
      '.kgo-ep-right{font-size:0.88em;opacity:0.8;flex-shrink:0;}' +
      '.kgo-ep-bar{height:0.22em;background:rgba(255,255,255,0.18);border-radius:0.2em;margin-top:0.45em;overflow:hidden;}' +
      '.kgo-ep.focus .kgo-ep-bar{background:rgba(0,0,0,0.15);}' +
      '.kgo-ep-bar > i{display:block;height:100%;background:#2ea043;}' +
      '.kgo-ep.watched{background:rgba(46,160,67,0.16);}' +
      '.kgo-ep.watched.focus{background:#fff;}' +
      '.kgo-ep.watched .kgo-ep-title{opacity:0.85;}' +
      '.kgo-watched-badge{display:inline-block;background:#2ea043;color:#fff;font-weight:700;font-size:0.85em;padding:0.25em 0.6em;border-radius:0.4em;white-space:nowrap;}' +
      '.kgo-progress-text{color:#3fb950;font-weight:600;white-space:nowrap;}' +
      '.kgo-ep.focus .kgo-progress-text{color:#1a7f37;}' +
      '.kgo-card-disliked{position:absolute;left:0.4em;bottom:0.4em;background:rgba(200,40,40,0.9);color:#fff;font-weight:700;font-size:0.8em;padding:0.2em 0.5em;border-radius:0.3em;z-index:2;}' +
      '.kgo-card-watched{position:absolute;right:0.4em;bottom:0.4em;width:1.7em;height:1.7em;line-height:1.7em;text-align:center;border-radius:50%;background:#2ea043;color:#fff;font-weight:800;font-size:1.05em;box-shadow:0 0 0.4em rgba(0,0,0,0.6);z-index:2;}';
    $('head').append('<style id="kinogo-online-plugin-styles">' + css + '</style>');
  }

  // ---------------------------------------------------------------------------
  // Catalog Component (Sidebar «KinoGo»: Categories, Pagination, Search)
  // ---------------------------------------------------------------------------

  // ---------------------------------------------------------------------------
  // Watched tracking helpers (Lampa.Timeline + local index of watched titles)
  // ---------------------------------------------------------------------------
  var KGO_WATCHED_KEY = 'kinogo_online_watched_titles';

  function kgoWatchedIndex() {
    var idx = {};
    try { idx = Lampa.Storage.get(KGO_WATCHED_KEY, '{}'); } catch (e) { idx = {}; }
    if (typeof idx === 'string') { try { idx = JSON.parse(idx); } catch (e2) { idx = {}; } }
    if (!idx || typeof idx !== 'object') idx = {};
    return idx;
  }

  function kgoWatchedMark(keys, state) {
    if (!keys || !keys.length) return;
    var idx = kgoWatchedIndex();
    var changed = false;
    for (var i = 0; i < keys.length; i++) {
      if (!keys[i]) continue;
      var k = String(keys[i]);
      if (state) { if (!idx[k]) { idx[k] = Date.now(); changed = true; } }
      else if (idx[k]) { delete idx[k]; changed = true; }
    }
    if (changed) { try { Lampa.Storage.set(KGO_WATCHED_KEY, idx); } catch (e) {} }
  }

  function kgoWatchedHas(keys) {
    var idx = kgoWatchedIndex();
    for (var i = 0; i < keys.length; i++) { if (keys[i] && idx[String(keys[i])]) return true; }
    return false;
  }

  function kgoTitleHash(titleKey, seasonNum, episodeNum) {
    var key = PLUGIN_ID + '_' + titleKey + '_s' + seasonNum + '_e' + episodeNum;
    return Lampa.Utils && typeof Lampa.Utils.hash === 'function' ? Lampa.Utils.hash(key) : key;
  }

  function kgoTimelineView(hash) {
    var r = { percent: 0, time: 0, duration: 0 };
    if (!Lampa.Timeline || typeof Lampa.Timeline.view !== 'function') return r;
    var v = Lampa.Timeline.view(hash);
    if (typeof v === 'number') { r.percent = v; return r; }
    if (v && typeof v === 'object') {
      r.percent = Math.min(100, Math.max(0, Math.round(parseFloat(v.percent) || 0)));
      r.time = parseFloat(v.time) || 0;
      r.duration = parseFloat(v.duration) || 0;
    }
    return r;
  }

  function kgoWatchState(hash) {
    var v = kgoTimelineView(hash);
    if (v.percent >= 85) return { state: 'watched', percent: 100, time: v.time, duration: v.duration };
    if (v.percent > 0 || v.time > 10) return { state: 'progress', percent: v.percent, time: v.time, duration: v.duration };
    return { state: 'none', percent: 0, time: 0, duration: 0 };
  }

  function kgoFormatTime(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    var pad = function (n) { return n < 10 ? '0' + n : String(n); };
    return h > 0 ? (h + ':' + pad(m) + ':' + pad(s)) : (pad(m) + ':' + pad(s));
  }

  function kgoSetTimeline(hash, watched) {
    if (!Lampa.Timeline || typeof Lampa.Timeline.update !== 'function') return;
    if (watched) Lampa.Timeline.update({ hash: hash, percent: 100, time: 1, duration: 1 });
    else Lampa.Timeline.update({ hash: hash, percent: 0, time: 0, duration: 0 });
  }

  function kgoItemKeys(item) {
    var keys = [];
    if (item.url) keys.push('url:' + item.url);
    var m = item.movie;
    if (m) {
      if (m.imdb_id) keys.push('imdb:' + m.imdb_id);
      if (m.kinopoisk_id) keys.push('kp:' + m.kinopoisk_id);
      if (m.id) keys.push('tmdb:' + m.id);
    }
    return keys;
  }

  // ---------------------------------------------------------------------------
  // «Не нравится»: скрытые из каталога тайтлы
  // ---------------------------------------------------------------------------
  var KGO_DISLIKE_KEY = 'kinogo_online_disliked';

  function kgoDislikeIndex() {
    var idx = {};
    try { idx = Lampa.Storage.get(KGO_DISLIKE_KEY, '{}'); } catch (e) { idx = {}; }
    if (typeof idx === 'string') { try { idx = JSON.parse(idx); } catch (e2) { idx = {}; } }
    if (!idx || typeof idx !== 'object') idx = {};
    return idx;
  }

  function kgoItemDisliked(item) {
    var idx = kgoDislikeIndex(), keys = kgoItemKeys(item);
    for (var i = 0; i < keys.length; i++) if (idx[keys[i]]) return true;
    return false;
  }

  function kgoSetDisliked(item, state) {
    var idx = kgoDislikeIndex(), keys = kgoItemKeys(item);
    if (!keys.length) return;
    for (var i = 0; i < keys.length; i++) delete idx[keys[i]];
    if (state) idx[keys[0]] = { t: item.title || '', time: Date.now(), keys: keys.slice(1) };
    // Остаётся не больше 500 скрытых тайтлов
    var ids = Object.keys(idx);
    if (ids.length > 500) {
      ids.sort(function (a, b) { return (idx[a].time || 0) - (idx[b].time || 0); });
      for (var j = 0; j < ids.length - 500; j++) delete idx[ids[j]];
    }
    try { Lampa.Storage.set(KGO_DISLIKE_KEY, idx); } catch (e) {}
  }

  function kgoDislikedList() {
    var idx = kgoDislikeIndex(), list = [];
    for (var k in idx) {
      if (!idx.hasOwnProperty(k)) continue;
      var v = idx[k] || {};
      list.push({ key: k, title: v.t || '', time: v.time || 0 });
    }
    list.sort(function (a, b) { return b.time - a.time; });
    return list;
  }

  function kgoUndislikeKey(key) {
    var idx = kgoDislikeIndex();
    delete idx[key];
    try { Lampa.Storage.set(KGO_DISLIKE_KEY, idx); } catch (e) {}
  }

  // ---------------------------------------------------------------------------
  // История просмотра (открытые тайтлы) и проверка новых сезонов
  // ---------------------------------------------------------------------------
  var KGO_HISTORY_KEY = 'kinogo_online_history';

  function kgoHistory() {
    var list = [];
    try { list = Lampa.Storage.get(KGO_HISTORY_KEY, '[]'); } catch (e) { list = []; }
    if (typeof list === 'string') { try { list = JSON.parse(list); } catch (e2) { list = []; } }
    return Object.prototype.toString.call(list) === '[object Array]' ? list : [];
  }

  function kgoSaveHistory(list) {
    if (list.length > 300) list.length = 300;
    try { Lampa.Storage.set(KGO_HISTORY_KEY, list); } catch (e) {}
  }

  function kgoSlimMovie(m) {
    if (!m) return null;
    var out = {};
    var f = ['id', 'title', 'name', 'original_title', 'original_name', 'poster_path', 'imdb_id', 'kinopoisk_id',
      'release_date', 'first_air_date', 'vote_average', 'genre_ids', 'media_type', 'overview'];
    for (var i = 0; i < f.length; i++) if (m[f[i]] !== undefined && m[f[i]] !== null) out[f[i]] = m[f[i]];
    if (out.overview && out.overview.length > 300) out.overview = out.overview.slice(0, 300);
    return out;
  }

  function kgoRemember(item) {
    var keys = kgoItemKeys(item);
    if (!keys.length) return;
    var list = kgoHistory(), old = null;
    for (var i = list.length - 1; i >= 0; i--) {
      if (keys.indexOf(list[i].k) >= 0) { old = list[i]; list.splice(i, 1); }
    }
    var slim = {
      title: item.title || '', year: item.year || '', poster: item.poster || '', rating: item.rating || '',
      isSeries: !!item.isSeries, source: item.source || (item.movie ? 'tmdb' : 'kinogo'), url: item.url || '',
      movie: kgoSlimMovie(item.movie)
    };
    var h = old || {};
    h.k = keys[0];
    h.item = slim;
    h.t = Date.now();
    list.unshift(h);
    kgoSaveHistory(list);
  }

  function kgoTmdbType(item) {
    var m = item.movie || {};
    if (m.media_type === 'tv' || m.media_type === 'movie') return m.media_type;
    return item.isSeries || m.first_air_date || (m.name && !m.title) ? 'tv' : 'movie';
  }

  // Уведомление о новой серии или сезоне: всплывает и остаётся в колокольчике Lampa
  function kgoNotify(key, title, text, poster, extra) {
    try { Lampa.Noty.show(title + ': ' + text); } catch (e) {}
    if (!Lampa.Notice || typeof Lampa.Notice.pushNotice !== 'function') return;
    var n = { id: 'kgo_' + key, from: 'lampa', title: title, text: text, time: new Date().getTime() };
    if (poster) n.poster = poster;
    if (extra) for (var k in extra) if (extra.hasOwnProperty(k)) n[k] = extra[k];
    try { Lampa.Notice.pushNotice('lampa', n, function () {}, function () {}); } catch (e2) {}
  }

  // Проверка новинок не чаще раза в 4 часа
  function kgoCheckDue(key) {
    var last = parseInt(Lampa.Storage.get(key, '0'), 10) || 0;
    var now = new Date().getTime();
    if (now - last < 4 * 3600 * 1000) return false;
    Lampa.Storage.set(key, String(now));
    return true;
  }

  // Новые сезоны и серии у сериалов из истории (по данным TMDB)
  function kgoCheckUpdates() {
    if (!kgoCheckDue('kinogo_online_updates_check')) return;
    var list = kgoHistory(), now = Date.now();
    var todo = [];
    for (var i = 0; i < list.length && todo.length < 15; i++) {
      var it = list[i].item || {};
      if (it.movie && it.movie.id && kgoTmdbType(it) === 'tv' && now - (list[i].t || 0) < 180 * 24 * 3600 * 1000) todo.push(list[i]);
    }
    var net = new Lampa.Reguest(), n = 0, changed = false;
    function next() {
      if (n >= todo.length) {
        if (changed) {
          // Сохраняем найденные номера сезонов и серий в свежую историю
          var fresh = kgoHistory();
          for (var a = 0; a < fresh.length; a++) {
            for (var b = 0; b < todo.length; b++) {
              if (fresh[a].k === todo[b].k) { fresh[a].ns = todo[b].ns; fresh[a].le = todo[b].le; }
            }
          }
          kgoSaveHistory(fresh);
        }
        return;
      }
      var h = todo[n++], m = h.item.movie;
      fetchTmdbJson(net, 'tv/' + m.id, function (tv) {
        var ns = parseInt(tv.number_of_seasons, 10) || 0;
        var last = tv.last_episode_to_air || null;
        var le = last ? last.season_number + '-' + last.episode_number : '';
        var title = tv.name || h.item.title;
        var card = { id: tv.id, name: tv.name, original_name: tv.original_name, poster_path: tv.poster_path,
          first_air_date: tv.first_air_date, number_of_seasons: ns, source: 'tmdb' };
        var poster = tv.poster_path ? tmdbPoster(tv.poster_path) : h.item.poster;
        if (h.ns && ns > h.ns) {
          kgoNotify(tv.id + '_s' + ns, title, 'Вышел ' + ns + ' сезон', poster, { card: card, method: 'tv' });
        } else if (h.le && le && le !== h.le) {
          kgoNotify(tv.id + '_e' + le, title, 'Вышла новая серия: ' + last.season_number + ' сезон, ' + last.episode_number + ' серия', poster, { card: card, method: 'tv' });
        }
        if (ns !== h.ns || le !== h.le) { h.ns = ns; h.le = le; changed = true; }
        setTimeout(next, 300);
      }, function () { setTimeout(next, 300); });
    }
    next();
  }

  function kgoItemWatched(item) {
    var keys = kgoItemKeys(item);
    if (kgoWatchedHas(keys)) return true;
    var m = item.movie;
    if (m && !item.isSeries) {
      var tk = m.imdb_id || m.kinopoisk_id || m.id;
      if (tk && kgoWatchState(kgoTitleHash(tk, '0', '1')).state !== 'none') return true;
    }
    return false;
  }

  function KinogoCatalogComponent(object) {
    var network = new Lampa.Reguest();
    var scroll = new Lampa.Scroll({ mask: true, over: true });
    scroll.minus();
    var wrap = $('<div class="kgo-wrap"></div>');
    var bar = $('<div class="kgo-bar"></div>');
    var catsBox = $('<div class="kgo-cats"></div>');
    var grid = $('<div class="kgo-grid"></div>');
    var moreWrap = $('<div class="kgo-more-wrap"></div>');
    var emptyBox = $('<div class="kgo-empty" style="display:none;"></div>');

    var activeCat = CATEGORIES[0];
    var view = object.kgo_view || '';
    var searchQuery = '';
    var currentPage = 1;
    var hasNext = false;
    var loading = false;
    var destroyed = false;
    var lastFocused = null;

    wrap.append(bar);
    wrap.append(catsBox);
    wrap.append(grid);
    wrap.append(moreWrap);
    wrap.append(emptyBox);
    scroll.append(wrap);
    scroll.onEnd = function () { if (typeof hasNext !== 'undefined' && hasNext && !loading && !destroyed) { if (searchQuery) loadSearch(searchQuery, currentPage + 1, true); else loadCatalog(currentPage + 1, true); } };

    function setLoader(state) {
      if (Lampa.Activity && typeof Lampa.Activity.loader === 'function') {
        Lampa.Activity.loader(state);
      }
    }

    function setFocusCollection() {
      kgoLayerUpdate();
      Lampa.Controller.collectionSet(scroll.render());
      var target = lastFocused && $.contains(document.documentElement, lastFocused) ? lastFocused : false;
      Lampa.Controller.collectionFocus(target, scroll.render());
    }

    function renderBar() {
      bar.empty();

      if (view) {
        if (view === 'history') {
          var clearBtn = $('<div class="kgo-btn selector">Очистить историю</div>');
          clearBtn.on('hover:focus', function () { lastFocused = this; scroll.update($(this), true); });
          clearBtn.on('hover:enter', function () {
            Lampa.Select.show({
              title: 'Очистить историю?',
              items: [{ title: 'Да, очистить' }, { title: 'Отмена', cancel: true }],
              onSelect: function (it) {
                Lampa.Controller.toggle('content');
                if (it.cancel) return;
                kgoSaveHistory([]);
                showView();
              },
              onBack: function () { Lampa.Controller.toggle('content'); }
            });
          });
          bar.append(clearBtn);
        } else {
          var refBtn = $('<div class="kgo-btn selector">Обновить</div>');
          refBtn.on('hover:focus', function () { lastFocused = this; scroll.update($(this), true); });
          refBtn.on('hover:enter', function () { showView(); });
          bar.append(refBtn);
        }
        bar.append('<div class="kgo-status">' + (view === 'history' ? 'История просмотра' : 'Рекомендации для вас') + ' · ' + grid.children().length + '</div>');
        return;
      }

      var searchBtn = $('<div class="kgo-btn selector">' + (searchQuery ? ('Поиск: ' + escapeHtml(searchQuery)) : 'Поиск') + '</div>');
      searchBtn.on('hover:focus', function () { lastFocused = this; scroll.update($(this), true); });
      searchBtn.on('hover:enter', function () {
        Lampa.Input.edit({
          title: 'Поиск в ' + PLUGIN_NAME,
          value: searchQuery,
          free: true,
          nosave: true
        }, function (val) {
          var q = String(val || '').trim();
          searchQuery = q;
          if (q) {
            loadSearch(q, 1, false);
          } else {
            loadCatalog(1, false);
          }
        });
      });
      bar.append(searchBtn);

      if (searchQuery) {
        var clearBtn = $('<div class="kgo-btn selector">Сбросить поиск</div>');
        clearBtn.on('hover:focus', function () { lastFocused = this; scroll.update($(this), true); });
        clearBtn.on('hover:enter', function () {
          searchQuery = '';
          loadCatalog(1, false);
        });
        bar.append(clearBtn);
      }

      var settingsBtn = $('<div class="kgo-btn selector">Настройки</div>');
      settingsBtn.on('hover:focus', function () { lastFocused = this; scroll.update($(this), true); });
      settingsBtn.on('hover:enter', function () {
        openSettingsMenu(function () {
          if (searchQuery) loadSearch(searchQuery, 1, false);
          else loadCatalog(1, false);
        });
      });
      bar.append(settingsBtn);

      var histBtn = $('<div class="kgo-btn selector">История</div>');
      histBtn.on('hover:focus', function () { lastFocused = this; scroll.update($(this), true); });
      histBtn.on('hover:enter', function () {
        Lampa.Activity.push({ url: '', title: 'История — ' + PLUGIN_NAME, component: 'kinogo_online_catalog', kgo_view: 'history', page: 1 });
      });
      bar.append(histBtn);

      var recBtn = $('<div class="kgo-btn selector">Рекомендации</div>');
      recBtn.on('hover:focus', function () { lastFocused = this; scroll.update($(this), true); });
      recBtn.on('hover:enter', function () {
        Lampa.Activity.push({ url: '', title: 'Рекомендации — ' + PLUGIN_NAME, component: 'kinogo_online_catalog', kgo_view: 'recs', page: 1 });
      });
      bar.append(recBtn);

      if (kgoDislikedList().length) {
        var hiddenBtn = $('<div class="kgo-btn selector">Скрытые</div>');
        hiddenBtn.on('hover:focus', function () { lastFocused = this; scroll.update($(this), true); });
        hiddenBtn.on('hover:enter', function () {
          var list = kgoDislikedList(), items = [];
          for (var i = 0; i < list.length; i++) items.push({ title: list[i].title || 'Без названия', subtitle: 'Вернуть в каталог', key: list[i].key });
          Lampa.Select.show({
            title: 'Скрытые («Не нравится»)',
            items: items,
            onSelect: function (it) {
              kgoUndislikeKey(it.key);
              Lampa.Noty.show('Возвращено в каталог');
              if (searchQuery) loadSearch(searchQuery, 1, false);
              else loadCatalog(1, false);
            },
            onBack: function () { Lampa.Controller.toggle('content'); }
          });
        });
        bar.append(hiddenBtn);
      }

      var modeLabel = getCatalogMode() === 'tmdb' ? 'TMDB → Плеер 1' : getMirror().replace(/^https?:\/\//, '');
      bar.append('<div class="kgo-status">' + escapeHtml(modeLabel) + ' · стр. ' + currentPage + '</div>');
    }

    function renderCategories() {
      catsBox.empty();
      if (view) return;
      for (var i = 0; i < CATEGORIES.length; i++) {
        (function (cat) {
          var cls = 'kgo-btn selector' + (!searchQuery && activeCat.id === cat.id ? ' active' : '');
          var btn = $('<div class="' + cls + '">' + escapeHtml(cat.title) + '</div>');
          btn.on('hover:focus', function () { lastFocused = this; scroll.update($(this), true); });
          btn.on('hover:enter', function () {
            searchQuery = '';
            activeCat = cat;
            loadCatalog(1, false);
          });
          catsBox.append(btn);
        })(CATEGORIES[i]);
      }
    }

    function renderMoreButton() {
      kgoLayerUpdate();
      moreWrap.empty();
      if (!hasNext) return;
      var moreBtn = $('<div class="kgo-btn selector" style="display:inline-block;">Загрузить ещё (стр. ' + (currentPage + 1) + ')</div>');
      moreBtn.on('hover:focus', function () { lastFocused = this; scroll.update($(this), true); });
      moreBtn.on('hover:enter', function () {
        if (searchQuery) loadSearch(searchQuery, currentPage + 1, true);
        else loadCatalog(currentPage + 1, true);
      });
      moreWrap.append(moreBtn);
    }

    function appendCards(items) {
      for (var i = 0; i < items.length; i++) {
        (function (item) {
          var disliked = kgoItemDisliked(item);
          if (disliked && !searchQuery) return;
          var badgeLeft = item.isSeries ? '<div class="kgo-badge kgo-badge-left">Сериал</div>' : '';
          var badgeRight = item.rating ? '<div class="kgo-badge">' + escapeHtml(item.rating) + '</div>' : '';
          var posterHtml = item.poster ? '<img src="' + escapeHtml(item.poster) + '" alt="">' : '';
          var watchedBadge = kgoItemWatched(item) ? '<div class="kgo-card-watched">\u2713</div>' : '';
          var card = $(
            '<div class="kgo-card selector">' +
              '<div class="kgo-card-inner">' +
                '<div class="kgo-poster-box">' + posterHtml + badgeLeft + badgeRight + watchedBadge + (disliked ? '<div class="kgo-card-disliked">Не нравится</div>' : '') + '</div>' +
                '<div class="kgo-card-meta">' +
                  '<div class="kgo-card-title">' + escapeHtml(item.title) + '</div>' +
                  '<div class="kgo-card-sub">' + escapeHtml(item.year || (item.isSeries ? 'Сериал' : 'Фильм')) + '</div>' +
                '</div>' +
              '</div>' +
            '</div>'
          );

          card.on('hover:focus', function () {
            lastFocused = this;
            scroll.update($(this), true);
          });

          card.on('hover:enter', function () {
            kgoRemember(item);
            if (item.source === 'kinogo' && item.url) {
              Lampa.Activity.push({
                url: '',
                title: item.title + ' — ' + PLUGIN_NAME,
                component: 'kinogo_online_detail',
                kinogo_url: item.url,
                fallback_title: item.title,
                fallback_poster: item.poster,
                page: 1
              });
            } else if (item.movie) {
              Lampa.Activity.push({
                url: '',
                title: item.title + ' — ' + PLUGIN_NAME,
                component: 'kinogo_online_detail',
                movie: item.movie,
                page: 1
              });
            }
          });

          // Долгое нажатие ОК: «Не нравится» / «Вернуть в каталог»
          card.on('hover:long', function () {
            var off = kgoItemDisliked(item);
            var seen = kgoItemWatched(item);
            Lampa.Select.show({
              title: item.title || PLUGIN_NAME,
              items: [
                { title: seen ? 'Снять отметку «Просмотрено»' : 'Отметить просмотренным', act: 'seen' },
                { title: off ? 'Вернуть в каталог' : 'Не нравится', subtitle: off ? 'Снова показывать в каталоге' : 'Больше не показывать в каталоге', act: 'dislike' }
              ],
              onSelect: function (sel) {
                if (sel.act === 'seen') {
                  kgoWatchedMark(kgoItemKeys(item), !seen);
                  if (!seen) kgoRemember(item);
                  else if (item.movie && !item.isSeries) {
                    var tk = item.movie.imdb_id || item.movie.kinopoisk_id || item.movie.id;
                    if (tk) kgoSetTimeline(kgoTitleHash(tk, '0', '1'), false);
                  }
                  card.find('.kgo-card-watched').remove();
                  if (kgoItemWatched(item)) card.find('.kgo-poster-box').append('<div class="kgo-card-watched">\u2713</div>');
                  Lampa.Noty.show(seen ? 'Отметка снята' : 'Отмечено как просмотренное');
                  Lampa.Controller.toggle('content');
                  return;
                }
                kgoSetDisliked(item, !off);
                Lampa.Noty.show(off ? 'Возвращено в каталог' : 'Скрыто из каталога. Вернуть можно кнопкой «Скрытые»');
                renderBar();
                if (!off && !searchQuery) {
                  lastFocused = card.next()[0] || card.prev()[0] || null;
                  card.remove();
                } else {
                  card.find('.kgo-card-disliked').remove();
                  if (!off) card.find('.kgo-poster-box').append('<div class="kgo-card-disliked">Не нравится</div>');
                }
                Lampa.Controller.toggle('content');
              },
              onBack: function () { Lampa.Controller.toggle('content'); }
            });
          });

          card.data('kgoItem', item);
          grid.append(card);
        })(items[i]);
      }
    }

    function mapTmdbResults(results) {
      var out = [];
      if (!results || !results.length) return out;
      for (var i = 0; i < results.length; i++) {
        var m = results[i];
        if (!m || m.media_type === 'person') continue;
        var title = m.title || m.name || m.original_title || m.original_name || '';
        if (!title) continue;
        var dateStr = m.release_date || m.first_air_date || '';
        var year = dateStr ? String(dateStr).slice(0, 4) : '';
        var isSeries = m.media_type === 'tv' || (!m.title && !!m.name);
        var rating = m.vote_average ? ('★ ' + Number(m.vote_average).toFixed(1)) : '';
        out.push({
          source: 'tmdb',
          title: title,
          year: year,
          poster: tmdbPoster(m.poster_path),
          rating: rating,
          isSeries: isSeries,
          movie: m
        });
      }
      return out;
    }

    function loadCatalog(page, append) {
      if (loading || destroyed) return;
      loading = true;
      setLoader(true);
      emptyBox.hide();

      if (getCatalogMode() === 'tmdb') {
        var sep = activeCat.tmdbPath.indexOf('?') === -1 ? '?' : '&';
        var endpoint = activeCat.tmdbPath + sep + 'page=' + page;
        fetchTmdbJson(
          network,
          endpoint,
          function (data) {
            if (destroyed) return;
            loading = false;
            setLoader(false);
            currentPage = page;
            hasNext = data.total_pages ? page < data.total_pages : false;
            if (!append) { grid.empty(); lastFocused = null; }
            renderCategories();
            renderBar();
            var items = mapTmdbResults(data.results || []);
            if (!items.length && !append) {
              emptyBox.text('Каталог пуст.').show();
            } else {
              appendCards(items);
            }
            renderMoreButton();
            setFocusCollection();
          },
          function (errMsg) {
            if (destroyed) return;
            loading = false;
            setLoader(false);
            renderCategories();
            renderBar();
            if (!append) { grid.empty(); emptyBox.text('Ошибка загрузки каталога: ' + errMsg).show(); }
            Lampa.Noty.show(PLUGIN_NAME + ': ' + errMsg);
            setFocusCollection();
          }
        );
        return;
      }

      var mirror = getMirror();
      var path = activeCat.kinogoPath || '/';
      var url = page > 1 ? (mirror + path + 'page/' + page + '/') : (mirror + path);

      fetchKinogoHtml(
        network,
        url,
        function (html) {
          if (destroyed) return;
          loading = false;
          setLoader(false);
          var parsed = parseKinogoCatalogHtml(html, mirror);
          currentPage = page;
          hasNext = parsed.hasNext && parsed.items.length > 0;
          if (!append) { grid.empty(); lastFocused = null; }
          renderCategories();
          renderBar();
          if (!parsed.items.length && !append) {
            emptyBox.text('Не удалось разобрать каталог ' + mirror).show();
          } else {
            appendCards(parsed.items);
          }
          renderMoreButton();
          setFocusCollection();
        },
        function (errMsg) {
          if (destroyed) return;
          loading = false;
          setLoader(false);
          renderCategories();
          renderBar();
          if (!append) { grid.empty(); emptyBox.text(errMsg).show(); }
          Lampa.Noty.show(PLUGIN_NAME + ': ' + errMsg);
          setFocusCollection();
        }
      );
    }

    function loadSearch(query, page, append) {
      if (loading || destroyed) return;
      loading = true;
      setLoader(true);
      emptyBox.hide();

      if (getCatalogMode() === 'tmdb') {
        var endpoint = 'search/multi?query=' + encodeURIComponent(query) + '&page=' + page;
        fetchTmdbJson(
          network,
          endpoint,
          function (data) {
            if (destroyed) return;
            loading = false;
            setLoader(false);
            currentPage = page;
            hasNext = data.total_pages ? page < data.total_pages : false;
            if (!append) { grid.empty(); lastFocused = null; }
            renderCategories();
            renderBar();
            var items = mapTmdbResults(data.results || []);
            if (!items.length && !append) {
              emptyBox.text('По запросу «' + query + '» ничего не найдено.').show();
            } else {
              appendCards(items);
            }
            renderMoreButton();
            setFocusCollection();
          },
          function (errMsg) {
            if (destroyed) return;
            loading = false;
            setLoader(false);
            renderCategories();
            renderBar();
            if (!append) { grid.empty(); emptyBox.text('Ошибка поиска: ' + errMsg).show(); }
            Lampa.Noty.show(PLUGIN_NAME + ': ' + errMsg);
            setFocusCollection();
          }
        );
        return;
      }

      var mirror = getMirror();
      var url = mirror + '/index.php?do=search&subaction=search&story=' + encodeURIComponent(query) + (page > 1 ? ('&search_start=' + page) : '');
      fetchKinogoHtml(
        network,
        url,
        function (html) {
          if (destroyed) return;
          loading = false;
          setLoader(false);
          var parsed = parseKinogoCatalogHtml(html, mirror);
          currentPage = page;
          hasNext = parsed.hasNext && parsed.items.length > 0;
          if (!append) { grid.empty(); lastFocused = null; }
          renderCategories();
          renderBar();
          if (!parsed.items.length && !append) {
            emptyBox.text('По запросу «' + query + '» ничего не найдено.').show();
          } else {
            appendCards(parsed.items);
          }
          renderMoreButton();
          setFocusCollection();
        },
        function (errMsg) {
          if (destroyed) return;
          loading = false;
          setLoader(false);
          renderCategories();
          renderBar();
          if (!append) { grid.empty(); emptyBox.text(errMsg).show(); }
          Lampa.Noty.show(PLUGIN_NAME + ': ' + errMsg);
          setFocusCollection();
        }
      );
    }

    function showItems(items, empty) {
      loading = false;
      setLoader(false);
      grid.empty();
      lastFocused = null;
      hasNext = false;
      currentPage = 1;
      appendCards(items);
      renderBar();
      renderMoreButton();
      if (!grid.children().length) emptyBox.text(empty).show();
      else emptyBox.hide();
      setFocusCollection();
    }

    // Рекомендации TMDB по последним открытым тайтлам
    function loadRecs() {
      var hist = kgoHistory(), seeds = [], seen = {};
      for (var i = 0; i < hist.length; i++) {
        var it = hist[i].item || {};
        if (it.movie && it.movie.id) {
          seen[kgoTmdbType(it) + it.movie.id] = 1;
          if (seeds.length < 6) seeds.push(it);
        }
      }
      if (!seeds.length) {
        return showItems([], 'Пока не на что опереться. Откройте или посмотрите несколько фильмов, и здесь появятся рекомендации.');
      }
      loading = true;
      setLoader(true);
      var left = seeds.length, found = {}, order = [];
      for (var s = 0; s < seeds.length; s++) {
        (function (seed, weight) {
          var type = kgoTmdbType(seed);
          fetchTmdbJson(network, type + '/' + seed.movie.id + '/recommendations?page=1', function (data) {
            if (destroyed) return;
            var res = data.results || [];
            for (var k = 0; k < res.length; k++) {
              var r = res[k];
              if (!r || !r.id || !r.poster_path || r.adult) continue;
              r.media_type = r.media_type || type;
              var key = r.media_type + r.id;
              if (seen[key]) continue;
              if (!found[key]) { found[key] = { r: r, s: 0 }; order.push(key); }
              found[key].s += weight * (1 - k / 40) + (r.vote_average || 0) / 50;
            }
            if (--left === 0) finish();
          }, function () {
            if (destroyed) return;
            if (--left === 0) finish();
          });
        })(seeds[s], 1 - s * 0.1);
      }
      function finish() {
        order.sort(function (a, b) { return found[b].s - found[a].s; });
        var items = mapTmdbResults(order.slice(0, 60).map(function (k) { return found[k].r; }));
        showItems(items, 'Не удалось подобрать рекомендации. Попробуйте позже.');
      }
    }

    function showView() {
      emptyBox.hide();
      if (view === 'history') {
        showItems(kgoHistory().map(function (h) { return h.item; }), 'История пуста. Здесь будет всё, что вы открывали.');
      } else loadRecs();
    }

    this.create = function () {
      renderCategories();
      renderBar();
      if (view) showView();
      else loadCatalog(1, false);
      return this.render();
    };

    this.start = function () {
      grid.find('.kgo-card').each(function () {
        var c = $(this);
        var it = c.data('kgoItem');
        if (!it) return;
        var has = c.find('.kgo-card-watched').length > 0;
        var w = kgoItemWatched(it);
        if (w && !has) c.find('.kgo-poster-box').append('<div class="kgo-card-watched">\u2713</div>');
        else if (!w && has) c.find('.kgo-card-watched').remove();
      });
      Lampa.Controller.add('content', {
        toggle: function () { setFocusCollection(); },
        left: function () {
          if (Navigator.canmove('left')) Navigator.move('left');
          else Lampa.Controller.toggle('menu');
        },
        right: function () { Navigator.move('right'); },
        up: function () {
          if (Navigator.canmove('up')) Navigator.move('up');
          else Lampa.Controller.toggle('head');
        },
        down: function () { Navigator.move('down'); },
        back: function () { Lampa.Activity.backward(); }
      });
      Lampa.Controller.toggle('content');
      kgoLayerUpdate();
    };

    this.pause = function () {};
    this.stop = function () {};
    this.render = function () { return scroll.render(); };
    this.destroy = function () {
      destroyed = true;
      network.clear();
      scroll.destroy();
      wrap.remove();
    };
  }

  // ---------------------------------------------------------------------------
  // Detail & Player Component (Movies & Series via api.datavex.ws direct HLS)
  // ---------------------------------------------------------------------------

  function KinogoDetailComponent(object) {
    var network = new Lampa.Reguest();
    var scroll = new Lampa.Scroll({ mask: true, over: true });
    scroll.minus();
    var wrap = $('<div class="kgo-wrap"></div>');
    var bar = $('<div class="kgo-bar"></div>');
    var headerBox = $('<div></div>');
    var seasonsBox = $('<div class="kgo-seasons"></div>');
    var episodesBox = $('<div class="kgo-episodes"></div>');
    var emptyBox = $('<div class="kgo-empty" style="display:none;"></div>');

    var embedData = null;
    var activeSeason = null;
    var activeVoiceFilter = '';
    var metaTitle = '';
    var metaPoster = '';
    var metaDesc = '';
    var metaId = '';
    var metaKeys = [];
    var lastPlayedKey = '';
    var destroyed = false;
    var lastFocused = null;

    wrap.append(bar);
    wrap.append(headerBox);
    wrap.append(seasonsBox);
    wrap.append(episodesBox);
    wrap.append(emptyBox);
    scroll.append(wrap);

    function setLoader(state) {
      if (Lampa.Activity && typeof Lampa.Activity.loader === 'function') {
        Lampa.Activity.loader(state);
      }
    }

    function setFocusCollection() {
      kgoLayerUpdate();
      Lampa.Controller.collectionSet(scroll.render());
      var target = lastFocused && $.contains(document.documentElement, lastFocused) ? lastFocused : false;
      Lampa.Controller.collectionFocus(target, scroll.render());
    }

    function addMetaKey(k) {
      if (k && metaKeys.indexOf(k) < 0) metaKeys.push(k);
    }

    function getTimelineHash(seasonNum, episodeNum) {
      return kgoTitleHash(metaId || (embedData && embedData.id) || metaTitle, seasonNum, episodeNum);
    }

    function syncTitleIndex(anyProgress) {
      var keys = metaKeys.slice();
      if (metaId) keys.push('imdb:' + metaId);
      kgoWatchedMark(keys, anyProgress);
    }

    function buildRow(key, titleText, subText, hash, onPlay) {
      var st = kgoWatchState(hash);
      var right = 'HLS';
      var barHtml = '';
      if (st.state === 'watched') {
        right = '<span class="kgo-watched-badge">\u2713 Просмотрено</span>';
        barHtml = '<div class="kgo-ep-bar"><i style="width:100%"></i></div>';
      } else if (st.state === 'progress') {
        right = '<span class="kgo-progress-text">Просмотрено ' + st.percent + '%' + (st.time > 0 ? ' (' + kgoFormatTime(st.time) + ')' : '') + '</span>';
        barHtml = '<div class="kgo-ep-bar"><i style="width:' + Math.max(2, st.percent) + '%"></i></div>';
      }
      var row = $(
        '<div class="kgo-ep selector' + (st.state === 'watched' ? ' watched' : '') + '" data-kgo-key="' + escapeHtml(key) + '">' +
          '<div class="kgo-ep-main">' +
            '<div class="kgo-ep-title">' + escapeHtml(titleText) + '</div>' +
            '<div class="kgo-ep-sub">' + escapeHtml(subText) + '</div>' +
            barHtml +
          '</div>' +
          '<div class="kgo-ep-right">' + right + '</div>' +
        '</div>'
      );
      row.on('hover:focus', function () { lastFocused = this; scroll.update($(this), true); });
      row.on('hover:enter', function () {
        lastPlayedKey = key;
        syncTitleIndex(true);
        onPlay();
      });
      row.on('hover:long', function () {
        var cur = kgoWatchState(hash);
        var markWatched = cur.state === 'none';
        Lampa.Select.show({
          title: titleText,
          items: [{ title: markWatched ? 'Отметить как просмотрено' : 'Сбросить отметку просмотра', value: markWatched ? 'mark' : 'reset' }],
          onSelect: function (a) {
            kgoSetTimeline(hash, a.value === 'mark');
            lastPlayedKey = key;
            rerenderControls();
            Lampa.Controller.toggle('content');
          },
          onBack: function () { Lampa.Controller.toggle('content'); }
        });
      });
      return { row: row, state: st.state };
    }

    function rerenderControls() {
      if (!embedData || !embedData.ok) return;
      if (embedData.isSeries) renderSeriesControls(); else renderMovieControls();
      if (lastPlayedKey) {
        var t = episodesBox.find('[data-kgo-key="' + lastPlayedKey + '"]');
        if (t.length) lastFocused = t[0];
      }
    }

    function titleKeys() {
      var keys = metaKeys.slice();
      if (metaId) keys.push('imdb:' + metaId);
      return keys;
    }

    function renderBar() {
      bar.empty();

      var seenTitle = kgoWatchedHas(titleKeys());
      var seenBtn = $('<div class="kgo-btn selector">' + (seenTitle ? 'Просмотрено \u2713' : 'Отметить просмотренным') + '</div>');
      seenBtn.on('hover:focus', function () { lastFocused = this; scroll.update($(this), true); });
      seenBtn.on('hover:enter', function () {
        var on = !kgoWatchedHas(titleKeys());
        kgoWatchedMark(titleKeys(), on);
        Lampa.Noty.show(on ? 'Отмечено как просмотренное' : 'Отметка снята');
        renderBar();
        lastFocused = bar.children()[0];
        setFocusCollection();
      });
      bar.append(seenBtn);

      var settingsBtn = $('<div class="kgo-btn selector">Настройки</div>');
      settingsBtn.on('hover:focus', function () { lastFocused = this; scroll.update($(this), true); });
      settingsBtn.on('hover:enter', function () {
        openSettingsMenu(function () {});
      });
      bar.append(settingsBtn);

      if (embedData && embedData.ok) {
        var voices = getAvailableVoices();
        if (voices.length > 1) {
          var vBtn = $('<div class="kgo-btn selector">Озвучки (' + voices.length + ')</div>');
          vBtn.on('hover:focus', function () { lastFocused = this; scroll.update($(this), true); });
          vBtn.on('hover:enter', function () {
            var items = [{ title: 'Все озвучки (переключение в плеере)', value: '', selected: !activeVoiceFilter }];
            for (var i = 0; i < voices.length; i++) {
              items.push({
                title: voices[i],
                subtitle: 'Доступно в аудиодорожках плеера',
                value: voices[i],
                selected: activeVoiceFilter === voices[i]
              });
            }
            Lampa.Select.show({
              title: 'Доступные озвучки',
              items: items,
              onSelect: function (sel) {
                activeVoiceFilter = sel.value || '';
                Lampa.Noty.show(sel.value ? ('Озвучка «' + sel.value + '» — выберите её в меню аудиодорожек плеера') : 'Показаны все озвучки');
                Lampa.Controller.toggle('content');
              },
              onBack: function () {
                Lampa.Controller.toggle('content');
              }
            });
          });
          bar.append(vBtn);
        }
      }

      bar.append('<div class="kgo-status">' + PLUGIN_NAME + ' · Плеер 1 (HLS)</div>');
    }

    function getAvailableVoices() {
      if (!embedData) return [];
      if (!embedData.isSeries) return embedData.audio || [];
      if (activeSeason && activeSeason.episodes && activeSeason.episodes.length) {
        return activeSeason.episodes[0].audio || [];
      }
      return [];
    }

    function renderHeader() {
      setTimeout(kgoLayerUpdate, 0);
      headerBox.empty();
      var title = metaTitle || (embedData && embedData.title) || PLUGIN_NAME;
      var voices = getAvailableVoices();
      var voiceLine = voices.length ? ('Озвучки: ' + voices.slice(0, 6).join(', ') + (voices.length > 6 ? ' и др.' : '')) : '';
      var subCount = !embedData ? 0 : (embedData.isSeries ? ((activeSeason && activeSeason.episodes[0] && activeSeason.episodes[0].subtitles.length) || 0) : (embedData.subtitles ? embedData.subtitles.length : 0));
      var subLine = subCount ? ('Субтитры: ' + subCount + ' дор.') : '';
      var metaParts = [];
      if (voiceLine) metaParts.push(voiceLine);
      if (subLine) metaParts.push(subLine);

      var posterHtml = metaPoster ? '<div class="kgo-detail-poster"><img src="' + escapeHtml(metaPoster) + '" alt=""></div>' : '';
      var html =
        '<div class="kgo-detail-head">' +
          posterHtml +
          '<div class="kgo-detail-info">' +
            '<div class="kgo-detail-title">' + escapeHtml(title) + '</div>' +
            (metaParts.length ? '<div class="kgo-detail-meta">' + escapeHtml(metaParts.join(' · ')) + '</div>' : '') +
            (metaDesc ? '<div class="kgo-detail-desc">' + escapeHtml(metaDesc) + '</div>' : '') +
          '</div>' +
        '</div>';
      headerBox.append(html);
    }

    function buildPlayObject(title, hlsUrl, subtitles, hash) {
      var obj = applyPlayerModeOptions({
        kinogo_online: true,
        title: title,
        url: hlsUrl,
        quality: { 'Авто (HLS)': hlsUrl },
        timeline: Lampa.Timeline ? Lampa.Timeline.view(hash) : undefined
      });
      if (subtitles && subtitles.length) {
        obj.subtitles = subtitles;
      }
      return obj;
    }

    function renderMovieControls() {
      setTimeout(kgoLayerUpdate, 0);
      seasonsBox.empty();
      episodesBox.empty();
      if (!embedData || !embedData.hls) return;

      var title = metaTitle || embedData.title || PLUGIN_NAME;
      var hash = getTimelineHash('0', '1');
      var voiceSub = embedData.audio && embedData.audio.length
        ? ('Аудиодорожки: ' + embedData.audio.slice(0, 5).join(', '))
        : 'HLS-поток (Авто качество)';

      var built = buildRow('m', 'Смотреть: ' + title, voiceSub, hash, function () {
        var playObj = buildPlayObject(title, embedData.hls, embedData.subtitles, hash);
        Lampa.Player.play(playObj);
        Lampa.Player.playlist([playObj]);
      });
      var row = built.row;
      syncTitleIndex(built.state !== 'none');
      episodesBox.append(row);
    }

    function renderSeriesControls() {
      setTimeout(kgoLayerUpdate, 0);
      seasonsBox.empty();
      episodesBox.empty();
      if (!embedData || !embedData.seasons || !embedData.seasons.length) return;

      for (var s = 0; s < embedData.seasons.length; s++) {
        (function (seasonObj) {
          var isAct = activeSeason && activeSeason.season === seasonObj.season;
          var sEps = seasonObj.episodes || [];
          var sW = 0;
          for (var q = 0; q < sEps.length; q++) {
            if (kgoWatchState(getTimelineHash(sEps[q].season, sEps[q].episode)).state === 'watched') sW++;
          }
          var sLabel = escapeHtml(seasonObj.title) + (sEps.length && sW === sEps.length ? ' \u2713' : (sW > 0 ? ' \u00b7 ' + sW + '/' + sEps.length : ' (' + sEps.length + ')'));
          var btn = $('<div class="kgo-btn selector' + (isAct ? ' active' : '') + '">' + sLabel + '</div>');
          btn.on('hover:focus', function () { lastFocused = this; scroll.update($(this), true); });
          btn.on('hover:enter', function () {
            activeSeason = seasonObj;
            renderBar();
            renderHeader();
            renderSeriesControls();
            setFocusCollection();
          });
          seasonsBox.append(btn);
        })(embedData.seasons[s]);
      }

      if (!activeSeason) activeSeason = embedData.seasons[0];
      var eps = activeSeason.episodes || [];
      var baseTitle = metaTitle || embedData.title || PLUGIN_NAME;
      var anyProg = false;

      for (var i = 0; i < eps.length; i++) {
        (function (ep, idx) {
          var hash = getTimelineHash(ep.season, ep.episode);
          var epTitle = 'Серия ' + ep.episode;
          var subInfo = ep.audio && ep.audio.length
            ? ('Озвучки: ' + ep.audio.slice(0, 4).join(', '))
            : 'HLS';
          var built = buildRow('s' + ep.season + 'e' + ep.episode, epTitle, subInfo, hash, function () {
            var playlist = [];
            for (var j = 0; j < eps.length; j++) {
              var eItem = eps[j];
              var eHash = getTimelineHash(eItem.season, eItem.episode);
              var eTitle = baseTitle + ' — S' + eItem.season + 'E' + eItem.episode;
              playlist.push(buildPlayObject(eTitle, eItem.hls, eItem.subtitles, eHash));
            }
            Lampa.Player.play(playlist[idx]);
            Lampa.Player.playlist(playlist);
          });
          var row = built.row;
          if (built.state !== 'none') anyProg = true;
          episodesBox.append(row);
        })(eps[i], i);
      }
      if (anyProg) syncTitleIndex(true);
    }

    function loadEmbed(embedUrl) {
      if (destroyed) return;
      if (!embedUrl) {
        setLoader(false);
        renderBar();
        renderHeader();
        emptyBox.text('Для этого релиза не найден IMDb/КиноПоиск ID или ссылка на Плеер 1.').show();
        setFocusCollection();
        return;
      }

      setLoader(true);
      emptyBox.hide();
      seasonsBox.empty();
      episodesBox.empty();

      fetchEmbedDirect(
        network,
        embedUrl,
        function (html) {
          if (destroyed) return;
          setLoader(false);

          embedData = parseEmbedHtml(html);
          if (!embedData.ok) {
            renderBar();
            renderHeader();
            emptyBox.text(embedData.geo
              ? ('Плеер 1 (api.datavex.ws) недоступен для вашего региона (' + embedData.geo + '). Нужен VPN/прокси с IP из СНГ.')
              : embedData.blocked
              ? 'Видео заблокировано правообладателем в Плеере 1.'
              : 'Видео не найдено в базе KinoGo (Плеер 1) для этого релиза.'
            ).show();
            setFocusCollection();
            return;
          }

          if (embedData.isSeries && embedData.seasons.length) {
            activeSeason = embedData.seasons[0];
          }
          lastFocused = null;
          renderBar();
          renderHeader();
          if (embedData.isSeries) {
            renderSeriesControls();
          } else {
            renderMovieControls();
          }
          setFocusCollection();
        },
        function (errMsg) {
          if (destroyed) return;
          setLoader(false);
          renderBar();
          renderHeader();
          emptyBox.text('Не удалось загрузить поток KinoGo (Плеер 1): ' + errMsg).show();
          Lampa.Noty.show(PLUGIN_NAME + ': ' + errMsg);
          setFocusCollection();
        }
      );
    }

    function loadFromKinogoPage(pageUrl) {
      setLoader(true);
      emptyBox.hide();
      var mirror = getMirror();
      fetchKinogoHtml(
        network,
        pageUrl,
        function (html) {
          if (destroyed) return;
          var d = parseKinogoDetailHtml(html, pageUrl, mirror);
          if (d.title) metaTitle = d.title;
          if (d.poster) metaPoster = d.poster;
          if (d.description) metaDesc = d.description;
          if (d.embedUrl) {
            loadEmbed(d.embedUrl);
          } else {
            setLoader(false);
            renderBar();
            renderHeader();
            emptyBox.text('На странице kinogo.online не найден Плеер 1 (api.datavex.ws) — возможно, доступен только трейлер.').show();
            setFocusCollection();
          }
        },
        function (errMsg) {
          if (destroyed) return;
          setLoader(false);
          renderBar();
          renderHeader();
          emptyBox.text(errMsg).show();
          setFocusCollection();
        }
      );
    }

    this.create = function () {
      if (object.kinogo_url) {
        metaTitle = object.fallback_title || '';
        metaPoster = object.fallback_poster || '';
        metaId = object.kinogo_url;
        addMetaKey('url:' + object.kinogo_url);
        loadFromKinogoPage(object.kinogo_url);
      } else if (object.movie) {
        var m = object.movie;
        metaTitle = m.title || m.name || m.original_title || m.original_name || '';
        metaPoster = m.poster_path ? tmdbPoster(m.poster_path) : (m.img || '');
        metaDesc = m.overview || '';
        metaId = m.imdb_id || m.kinopoisk_id || m.id || metaTitle;
        if (m.imdb_id) addMetaKey('imdb:' + m.imdb_id);
        if (m.kinopoisk_id) addMetaKey('kp:' + m.kinopoisk_id);
        if (m.id) addMetaKey('tmdb:' + m.id);
        kgoRemember({ title: metaTitle, poster: metaPoster, isSeries: !!(m.name && !m.title) || !!m.first_air_date || m.number_of_seasons > 0,
          year: String(m.release_date || m.first_air_date || '').slice(0, 4), source: 'tmdb', movie: m,
          rating: m.vote_average ? ('\u2605 ' + Number(m.vote_average).toFixed(1)) : '' });

        setLoader(true);
        if (m.imdb_id) {
          loadEmbed(buildEmbedUrl({ embedHost: getEmbedHost(), imdbId: m.imdb_id }));
        } else if (m.kinopoisk_id) {
          loadEmbed(buildEmbedUrl({ embedHost: getEmbedHost(), kpId: m.kinopoisk_id }));
        } else {
          resolveImdbId(network, m, function (imdbId) {
            if (destroyed) return;
            if (imdbId) {
              metaId = imdbId;
              loadEmbed(buildEmbedUrl({ embedHost: getEmbedHost(), imdbId: imdbId }));
            } else {
              setLoader(false);
              renderBar();
              renderHeader();
              emptyBox.text('Не удалось получить IMDb ID для «' + metaTitle + '».').show();
              setFocusCollection();
            }
          });
        }
      } else {
        renderBar();
        emptyBox.text('Не указан релиз для просмотра.').show();
      }
      return this.render();
    };

    this.start = function () {
      if (embedData && embedData.ok) {
        renderBar();
        rerenderControls();
      }
      Lampa.Controller.add('content', {
        toggle: function () { setFocusCollection(); },
        left: function () {
          if (Navigator.canmove('left')) Navigator.move('left');
          else Lampa.Controller.toggle('menu');
        },
        right: function () { Navigator.move('right'); },
        up: function () {
          if (Navigator.canmove('up')) Navigator.move('up');
          else Lampa.Controller.toggle('head');
        },
        down: function () { Navigator.move('down'); },
        back: function () { Lampa.Activity.backward(); }
      });
      Lampa.Controller.toggle('content');
      kgoLayerUpdate();
    };

    this.pause = function () {};
    this.stop = function () {};
    this.render = function () { return scroll.render(); };
    this.destroy = function () {
      destroyed = true;
      network.clear();
      scroll.destroy();
      wrap.remove();
    };
  }

  // ---------------------------------------------------------------------------
  // Registration: Manifest, Sidebar Menu, Full Card Button
  // ---------------------------------------------------------------------------

  function registerManifest() {
    if (!Lampa.Manifest) return;
    var manifest = {
      type: 'video',
      version: PLUGIN_VERSION,
      name: PLUGIN_NAME,
      description: 'Фильмы и сериалы KinoGo (Плеер 1 — прямые HLS-потоки с озвучками и субтитрами)',
      component: 'kinogo_online_catalog'
    };

    if (Object.prototype.toString.call(Lampa.Manifest.plugins) === '[object Array]') {
      Lampa.Manifest.plugins.push(manifest);
    } else if (Lampa.Manifest.plugins && typeof Lampa.Manifest.plugins === 'object') {
      Lampa.Manifest.plugins = [Lampa.Manifest.plugins, manifest];
    } else {
      Lampa.Manifest.plugins = manifest;
    }
  }

  function addSidebarMenuItem() {
    var menuList = $('.menu .menu__list').eq(0);
    if (!menuList.length) return;
    if (menuList.find('.menu__item[data-action="' + PLUGIN_ID + '"]').length) return;

    var item = $(
      '<li class="menu__item selector" data-action="' + PLUGIN_ID + '">' +
        '<div class="menu__ico">' + ICON_SVG + '</div>' +
        '<div class="menu__text">' + PLUGIN_NAME + '</div>' +
      '</li>'
    );

    item.on('hover:enter', function () {
      Lampa.Activity.push({
        url: '',
        title: PLUGIN_NAME,
        component: 'kinogo_online_catalog',
        page: 1
      });
    });

    menuList.append(item);
  }

  function bindFullCardButton() {
    Lampa.Listener.follow('full', function (e) {
      if (e.type !== 'complite') return;
      if (!e.data || !e.data.movie) return;

      var render = e.object && e.object.activity && typeof e.object.activity.render === 'function'
        ? e.object.activity.render()
        : null;
      if (!render || !render.length) return;
      if (render.find('.view--' + PLUGIN_ID).length) return;

      var container = render.find('.full-start-new__buttons');
      if (!container.length) container = render.find('.full-start__buttons');
      if (!container.length) return;

      var btn = $(
        '<div class="full-start__button selector view--' + PLUGIN_ID + '">' +
          ICON_SVG +
          '<span>' + PLUGIN_NAME + '</span>' +
        '</div>'
      );

      btn.on('hover:enter', function () {
        Lampa.Activity.push({
          url: '',
          title: (e.data.movie.title || e.data.movie.name || PLUGIN_NAME) + ' — ' + PLUGIN_NAME,
          component: 'kinogo_online_detail',
          movie: e.data.movie,
          page: 1
        });
      });

      container.append(btn);
    });
  }

  function startPlugin() {
    injectStyles();
    registerManifest();

    Lampa.Component.add('kinogo_online_catalog', KinogoCatalogComponent);
    Lampa.Component.add('kinogo_online_detail', KinogoDetailComponent);

    addSidebarMenuItem();
    bindFullCardButton();
    bindAdFilter();
    setTimeout(kgoCheckUpdates, 20000);
  }

  if (window.appready) {
    startPlugin();
  } else {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') {
        startPlugin();
      }
    });
  }
})();
