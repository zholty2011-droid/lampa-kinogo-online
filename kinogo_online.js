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
  var PLUGIN_VERSION = '2.0.0';
  function kgoLayerUpdate() { try { if (window.Lampa && Lampa.Layer && typeof Lampa.Layer.update === 'function') Lampa.Layer.update(); } catch (e) {} }

  // Фильмы берутся из Internet Archive: общественное достояние, в основном до 1975 года
  var BASE = 'https://archive.org/';
  var MAX_YEAR = 1975;

  // Пометку о лицензии ставят сами загрузившие, поэтому дополнительно ограничиваем год и убираем эротику
  var FILTER = 'mediatype:movies AND licenseurl:*publicdomain* AND year:[1888 TO ' + MAX_YEAR + ']' +
    ' AND NOT title:(sex OR nude OR nudes OR nudist OR stag OR erotic OR striptease OR burlesk OR teaserama OR varietease)' +
    ' AND NOT subject:(sex OR nude OR nudity OR nudist OR erotic OR erotica OR exploitation OR sexploitation OR burlesque OR adult OR striptease OR porn)';

  function kgoCategory(id, title, params, to) {
    return { id: id, title: title, tmdbPath: 'discover/movie?sort_by=popularity.desc&include_adult=false&vote_count.gte=20' +
      '&primary_release_date.lte=' + (to || MAX_YEAR) + '-12-31' + params };
  }
  var CATEGORIES = [
    kgoCategory('films', 'Популярные', ''),
    kgoCategory('comedy', 'Комедии', '&with_genres=35'),
    kgoCategory('horror', 'Ужасы', '&with_genres=27'),
    kgoCategory('scifi', 'Фантастика', '&with_genres=878'),
    kgoCategory('crime', 'Криминал', '&with_genres=80'),
    kgoCategory('western', 'Вестерны', '&with_genres=37'),
    kgoCategory('cartoons', 'Мультфильмы', '&with_genres=16'),
    kgoCategory('silent', 'Немое кино', '', 1929)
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

  function first(value) {
    return Array.isArray(value) ? value[0] : value;
  }

  function text(value) {
    if (Array.isArray(value)) value = value.join(', ');
    return value === undefined || value === null ? '' : String(value);
  }

  function fileUrl(id, name, cors) {
    return BASE + (cors ? 'cors/' : 'download/') + encodeURIComponent(id) + '/' + name.split('/').map(encodeURIComponent).join('/');
  }

  function baseName(name) {
    return name.replace(/\.[^.\/]+$/, '').replace(/_512kb$/i, '');
  }

  function parseFiles(id, files) {
    var groups = {};
    var order = [];
    var subs = [];

    files.forEach(function (file) {
      var ext = (text(file.name).match(/\.([^.\/]+)$/) || ['', ''])[1].toLowerCase();

      if (ext === 'srt' || ext === 'vtt') return subs.push({ name: file.name, ext: ext });
      if (!/^(mp4|m4v|webm|ogv|mkv|avi|mpeg|mpg|mov)$/.test(ext)) return;

      var length = parseFloat(file.length) || 0;
      if (/:/.test(text(file.length))) {
        length = text(file.length).split(':').reduce(function (sum, part) { return sum * 60 + (parseFloat(part) || 0); }, 0);
      }
      // Заставки DVD-меню и файлы-пустышки
      if (length < 20 || !(parseInt(file.size, 10) > 500000)) return;

      var name = baseName(file.name);
      var key = name.toLowerCase();
      if (!groups[key]) {
        groups[key] = { key: name, title: name.split('/').pop().replace(/[_.]+/g, ' ').trim(), length: 0, original: 0, files: [] };
        order.push(key);
      }
      groups[key].length = Math.max(groups[key].length, length);
      if (file.source === 'original') groups[key].original = Math.max(groups[key].original, length);
      groups[key].files.push({
        name: file.name, ext: ext, height: parseInt(file.height, 10) || 0, size: parseInt(file.size, 10), length: length
      });
    });

    var videos = order.map(function (key) {
      var group = groups[key];
      // У копий длительность бывает битой, верим оригиналу. Недокодированные копии короче фильма
      group.length = group.original || group.length;
      var whole = group.files.filter(function (f) { return f.length > group.length * 0.9; });
      var play = whole.filter(function (f) { return /^(mp4|m4v|webm)$/.test(f.ext); });
      if (!play.length) {
        // Остальное тянет не каждый телевизор, берём один самый подходящий файл
        var rank = ['mkv', 'ogv', 'avi', 'mov', 'mpeg', 'mpg'];
        play = whole.sort(function (a, b) { return rank.indexOf(a.ext) - rank.indexOf(b.ext); }).slice(0, 1);
      }
      play.sort(function (a, b) { return b.height - a.height || b.size - a.size; });

      // 4K и многогигабайтные копии не потянет ни телефон, ни сам архив: берём их, только если других нет
      var light = play.filter(function (f) { return f.height <= 1100 && f.size < 4e9; });
      group.heavy = !light.length;
      if (light.length) play = light;
      group.height = play.length ? play[0].height || 480 : 0;

      group.quality = {};
      play.forEach(function (f) {
        var label = (f.height || 480) + 'p';
        if (!group.quality[label]) group.quality[label] = fileUrl(id, f.name);
      });
      group.url = play.length ? fileUrl(id, play[0].name) : '';
      return group;
    }).filter(function (group) { return group.url; });

    videos.forEach(function (video) {
      var seen = {};
      video.subtitles = [];
      subs.forEach(function (sub) {
        var name = sub.name.replace(/\.(srt|vtt)$/i, '');
        var tail = name.slice(video.key.length);
        var own = name.toLowerCase().indexOf(video.key.toLowerCase()) === 0 && (!tail || /^[._\- ]/.test(tail));
        if (!own && videos.length > 1) return;
        // Одни и те же субтитры часто лежат и в srt, и в vtt
        if (seen[name]) return;
        seen[name] = true;

        var auto = /\.asr$/i.test(name);
        var label = own ? tail.replace(/\.asr$/i, '').replace(/^[._\- ]+/, '') : name.split('/').pop();
        video.subtitles.push({
          label: auto ? 'Автоматические' + (label ? ' ' + label : '') : (label || 'Субтитры'),
          url: fileUrl(id, sub.name, true)
        });
      });
      video.subtitles.sort(function (a, b) { return /^Авто/.test(a.label) - /^Авто/.test(b.label); });
      video.subtitles.forEach(function (sub, index) { sub.index = index; });
    });

    return videos.sort(function (a, b) {
      return a.key.localeCompare(b.key, undefined, { numeric: true });
    });
  }

  // «Nosferatu_DVD_quality», «Charade (1963) 4K» -> только название
  function cleanTitle(title) {
    return text(title).toLowerCase()
      .replace(/\(.*?\)|\[.*?\]/g, ' ')
      .replace(/[^a-z0-9\u00c0-\u024f\u0400-\u04ff]+/g, ' ')
      .replace(/\b(?:dvd|hd|uhd|4k|full|movie|film|quality|restored|remastered|english|version|ipod|silent|\d{3,4}p)\b/g, ' ')
      .replace(/^\s*(?:the|a|an)\s/, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  // Подходящие записи архива: сначала точное название, потом с хвостом («Nosferatu - A Symphony of Terror (1922)»)
  function matchArchive(docs, names, year) {
    var exact = [], loose = [];
    var wanted = [];
    names.forEach(function (n) { n = cleanTitle(n); if (n && wanted.indexOf(n) < 0) wanted.push(n); });
    (docs || []).forEach(function (doc) {
      var raw = text(first(doc.title));
      var docYear = parseInt(first(doc.year), 10) || 0;
      if (Math.abs(docYear - year) > 1) return;
      if (/\b(?:trailers?|teaser|clips?|scenes?|excerpts?|review|commentary|soundtrack|part \d+|reel \d+)\b/i.test(raw)) return;
      var title = cleanTitle(raw);
      var bare = title.replace(new RegExp(' (?:' + (year - 1) + '|' + year + '|' + (year + 1) + ')$'), '');
      var id = first(doc.identifier);
      if (wanted.indexOf(title) >= 0 || wanted.indexOf(bare) >= 0) exact.push(id);
      // Хвост принимаем, только если год в скобках или сразу за названием: иначе это часто другое видео
      else if (wanted.some(function (w) {
        return title.indexOf(w + ' ') === 0 && (new RegExp('[(\\[]\\s*' + docYear).test(raw) || title.indexOf(w + ' ' + docYear) === 0);
      })) loose.push(id);
    });
    return exact.concat(loose);
  }

  // Длительность из TMDB отсекает отрывки и сборники
  function fitsRuntime(seconds, runtime) {
    if (!runtime) return seconds >= 600;
    return seconds >= runtime * 60 * 0.6 && seconds <= runtime * 60 * 1.5;
  }

  // Export pure helpers when loaded under Node.js for automated testing
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      cleanTitle: cleanTitle,
      matchArchive: matchArchive,
      fitsRuntime: fitsRuntime,
      parseFiles: parseFiles
    };
  }

  if (typeof window === 'undefined' || typeof Lampa === 'undefined') {
    return;
  }

  // ---------------------------------------------------------------------------
  // Network Helpers
  // ---------------------------------------------------------------------------

  function archiveJson(network, url, success, fail, retry) {
    network.silent(url, function (data) {
      // Поиск архива иногда разово отвечает {"error": ...} с кодом 200
      if (data && !data.error) success(data);
      else if (retry) archiveJson(network, url, success, fail, false);
      else fail();
    }, function () {
      if (retry) archiveJson(network, url, success, fail, false);
      else fail();
    }, false, { dataType: 'json' });
  }

  function archiveSearch(network, names, from, to, success, fail) {
    var seen = {};
    var titles = names.map(function (n) {
      return text(n).replace(/["\\]/g, ' ').replace(/\s+/g, ' ').trim();
    }).filter(function (n) {
      if (!n || seen[n]) return false;
      return (seen[n] = true);
    });
    if (!titles.length) return success([]);
    var query = FILTER + ' AND year:[' + from + ' TO ' + to + '] AND (' +
      titles.map(function (n) { return 'title:"' + n + '"'; }).join(' OR ') + ')';
    archiveJson(network, BASE + 'advancedsearch.php?q=' + encodeURIComponent(query) +
      '&fl[]=identifier&fl[]=title&fl[]=year&sort[]=' + encodeURIComponent('downloads desc') + '&rows=500&output=json',
    function (data) { success((data.response || {}).docs || []); }, fail, true);
  }

  function movieYear(m) {
    return parseInt(String((m && (m.release_date || m.first_air_date)) || ''), 10) || 0;
  }

  function isTvMovie(m) {
    return !!(m.first_air_date || m.number_of_seasons || m.media_type === 'tv' || (m.name && !m.title));
  }

  // Помечает карточки, которые есть в архиве. Один запрос на всю страницу каталога
  function markAvailable(network, items, done) {
    var old = items.filter(function (i) {
      var y = movieYear(i.movie);
      return !i.isSeries && y && y <= MAX_YEAR;
    });
    if (!old.length) return done(true);
    var years = old.map(function (i) { return movieYear(i.movie); });
    archiveSearch(network, old.map(function (i) { return i.movie.original_title || i.movie.title; }),
      Math.min.apply(null, years) - 1, Math.min(MAX_YEAR, Math.max.apply(null, years) + 1), function (docs) {
        old.forEach(function (i) {
          i.free = matchArchive(docs, [i.movie.original_title, i.movie.title], movieYear(i.movie)).length > 0;
        });
        done(true);
      }, function () { done(false); });
  }

  function fetchTmdbJson(network, endpoint, onSuccess, onError) {
    var sep = endpoint.indexOf('?') === -1 ? '?' : '&';
    var apiKey = (Lampa.TMDB && typeof Lampa.TMDB.key === 'function') ? Lampa.TMDB.key() : '';
    var params = (endpoint.indexOf('language=') === -1 ? 'language=ru-RU' : '') + (apiKey ? '&api_key=' + encodeURIComponent(apiKey) : '');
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

      bar.append('<div class="kgo-status">Internet Archive · стр. ' + currentPage + '</div>');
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
          var badgeLeft = item.isSeries ? '<div class="kgo-badge kgo-badge-left">Сериал</div>' : (item.free && searchQuery ? '<div class="kgo-badge kgo-badge-left">Бесплатно</div>' : '');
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
            if (!item.movie) {
              Lampa.Noty.show('Эта запись из старой версии. Найдите фильм через поиск.');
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

    function loadCatalog(page, append, tries, found) {
      if (loading || destroyed) return;
      loading = true;
      setLoader(true);
      emptyBox.hide();

      fetchTmdbJson(
        network,
        activeCat.tmdbPath + '&page=' + page,
        function (data) {
          if (destroyed) return;
          var items = mapTmdbResults(data.results || []);
          markAvailable(network, items, function (checked) {
            if (destroyed) return;
            loading = false;
            setLoader(false);
            currentPage = page;
            hasNext = data.total_pages ? page < data.total_pages : false;
            if (!append) { grid.empty(); lastFocused = null; }
            // Если архив не ответил, показываем всё: доступность проверится в карточке
            if (checked) items = items.filter(function (i) { return i.free; });
            var filled = (found || 0) + items.length;
            appendCards(items);
            renderCategories();
            renderBar();
            renderMoreButton();
            setFocusCollection();
            if (!grid.children().length && !hasNext) emptyBox.text('Каталог пуст.').show();
            // На странице могло почти ничего не найтись в архиве, добираем следующими
            if (checked && hasNext && filled < 12 && (tries || 0) < 5) loadCatalog(page + 1, true, (tries || 0) + 1, filled);
          });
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
    }

    function loadSearch(query, page, append) {
      if (loading || destroyed) return;
      loading = true;
      setLoader(true);
      emptyBox.hide();

      fetchTmdbJson(
        network,
        'search/multi?query=' + encodeURIComponent(query) + '&page=' + page,
        function (data) {
          if (destroyed) return;
          var items = mapTmdbResults(data.results || []);
          markAvailable(network, items, function (checked) {
            if (destroyed) return;
            loading = false;
            setLoader(false);
            currentPage = page;
            hasNext = data.total_pages ? page < data.total_pages : false;
            if (!append) { grid.empty(); lastFocused = null; }
            appendCards(items);
            renderCategories();
            renderBar();
            renderMoreButton();
            setFocusCollection();
            if (!grid.children().length) emptyBox.text('По запросу «' + query + '» ничего не найдено.').show();
          });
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
  // Detail & Player Component (фильмы из Internet Archive)
  // ---------------------------------------------------------------------------

  function KinogoDetailComponent(object) {
    var network = new Lampa.Reguest();
    var scroll = new Lampa.Scroll({ mask: true, over: true });
    scroll.minus();
    var wrap = $('<div class="kgo-wrap"></div>');
    var bar = $('<div class="kgo-bar"></div>');
    var headerBox = $('<div></div>');
    var episodesBox = $('<div class="kgo-episodes"></div>');
    var emptyBox = $('<div class="kgo-empty" style="display:none;"></div>');

    var video = null;
    var metaTitle = '';
    var metaPoster = '';
    var metaDesc = '';
    var metaYear = 0;
    var metaId = '';
    var metaKeys = [];
    var lastPlayedKey = '';
    var destroyed = false;
    var lastFocused = null;

    wrap.append(bar);
    wrap.append(headerBox);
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
      return kgoTitleHash(metaId || metaTitle, seasonNum, episodeNum);
    }

    function syncTitleIndex(anyProgress) {
      var keys = metaKeys.slice();
      if (metaId) keys.push('imdb:' + metaId);
      kgoWatchedMark(keys, anyProgress);
    }

    function buildRow(key, titleText, subText, hash, onPlay) {
      var st = kgoWatchState(hash);
      var right = '';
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
      if (!video) return;
      renderMovieControls();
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

      bar.append('<div class="kgo-status">' + PLUGIN_NAME + ' · Internet Archive</div>');
    }

    function renderHeader() {
      setTimeout(kgoLayerUpdate, 0);
      headerBox.empty();
      var title = metaTitle || PLUGIN_NAME;
      var metaParts = [];
      if (metaYear) metaParts.push(String(metaYear));
      if (video) metaParts.push(Math.round(video.length / 60) + ' мин');
      if (video && video.subtitles.length) metaParts.push('Субтитры: ' + video.subtitles.length);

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

    function renderMovieControls() {
      setTimeout(kgoLayerUpdate, 0);
      episodesBox.empty();
      if (!video) return;

      var hash = getTimelineHash('0', '1');
      var qualities = Object.keys(video.quality).join(', ');
      var built = buildRow('m', 'Смотреть: ' + metaTitle, 'Качество: ' + qualities + '. Язык может быть оригинальным', hash, function () {
        var playObj = {
          title: metaTitle,
          url: video.url,
          quality: Lampa.Arrays.clone(video.quality),
          timeline: Lampa.Timeline ? Lampa.Timeline.view(hash) : undefined
        };
        if (video.subtitles.length) playObj.subtitles = Lampa.Arrays.clone(video.subtitles);
        Lampa.Player.play(playObj);
        Lampa.Player.playlist([playObj]);
      });
      syncTitleIndex(built.state !== 'none');
      episodesBox.append(built.row);
    }

    function finish(message) {
      if (destroyed) return;
      setLoader(false);
      lastFocused = null;
      renderBar();
      renderHeader();
      if (message) emptyBox.text(message).show();
      else {
        emptyBox.hide();
        renderMovieControls();
        lastFocused = episodesBox.children()[0];
      }
      setFocusCollection();
    }

    var NOT_FREE = 'Бесплатно недоступен. В Internet Archive есть в основном старые фильмы, до ' + MAX_YEAR + ' года.';
    var NO_ANSWER = 'Internet Archive не отвечает. Проверьте интернет и откройте фильм ещё раз.';

    // Одного фильма в архиве бывает несколько копий, сравниваем первые и берём лучшую
    function tryArchive(ids, runtime) {
      if (!ids.length) return finish(NOT_FREE);
      ids = ids.slice(0, 6);
      var left = ids.length, failed = 0, best = null, bestScore = -1;

      function ready() {
        if (destroyed || --left) return;
        video = best;
        finish(best ? '' : (failed === ids.length ? NO_ANSWER : NOT_FREE));
      }

      ids.forEach(function (id, order) {
        archiveJson(network, BASE + 'metadata/' + encodeURIComponent(id), function (data) {
          (data.files ? parseFiles(id, data.files) : []).forEach(function (v) {
            if (!fitsRuntime(v.length, runtime)) return;
            // Качество важнее, при равном - субтитры, затем порядок выдачи
            var score = (v.heavy ? 0 : v.height * 100) + (v.subtitles.length ? 10 : 0) + (9 - order);
            if (score > bestScore) { bestScore = score; best = v; }
          });
          ready();
        }, function () { failed++; ready(); }, true);
      });
    }

    function findInArchive(m) {
      metaYear = movieYear(m);
      if (isTvMovie(m) || !metaYear || metaYear > MAX_YEAR) return finish(NOT_FREE);

      function search(names, runtime) {
        if (destroyed) return;
        archiveSearch(network, names, metaYear - 1, Math.min(MAX_YEAR, metaYear + 1), function (docs) {
          if (destroyed) return;
          tryArchive(matchArchive(docs, names, metaYear), runtime);
        }, function () { finish(NO_ANSWER); });
      }

      var names = [m.original_title, m.title].filter(Boolean);
      // В архиве названия чаще английские, а у иностранных фильмов оригинальное другое
      if (!m.id) return search(names, m.runtime || 0);
      fetchTmdbJson(network, 'movie/' + m.id + '?language=en-US', function (en) {
        search([en.title, en.original_title].concat(names).filter(Boolean), en.runtime || m.runtime || 0);
      }, function () { search(names, m.runtime || 0); });
    }

    this.create = function () {
      if (object.movie) {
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
        findInArchive(m);
      } else {
        renderBar();
        emptyBox.text('Не указан релиз для просмотра.').show();
      }
      return this.render();
    };

    this.start = function () {
      if (video) {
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
      description: 'Бесплатное старое кино из Internet Archive',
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
