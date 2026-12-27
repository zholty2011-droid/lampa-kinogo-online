/**
 * Internet Archive для Lampa
 * Каталог и поиск старого кино из archive.org (только записи с пометкой Public Domain).
 * ES5, без прокси и без ключей.
 */
(function () {
  'use strict';

  if (window.plugin_internet_archive_ready) return;
  window.plugin_internet_archive_ready = true;

  var VERSION = '1.0.0';
  var NAME = 'Internet Archive';
  var CATALOG = 'internet_archive_catalog';
  var DETAIL = 'internet_archive_detail';
  var BASE = 'https://archive.org/';
  var PAGE = 36;
  var MAX_YEAR = 1975;
  var KEY_FAVORITE = 'internet_archive_favorite';
  var KEY_HISTORY = 'internet_archive_history';
  var KEY_SORT = 'internet_archive_sort';

  // Пометку о лицензии ставят сами загрузившие, поэтому дополнительно ограничиваем год и убираем эротику
  var FILTER = 'mediatype:movies AND licenseurl:*publicdomain* AND year:[1888 TO ' + MAX_YEAR + ']' +
    ' AND NOT title:(sex OR nude OR nudes OR nudist OR stag OR erotic OR striptease OR burlesk OR teaserama OR varietease)' +
    ' AND NOT subject:(sex OR nude OR nudity OR nudist OR erotic OR erotica OR exploitation OR sexploitation OR burlesque OR adult OR striptease OR porn)';

  var CATEGORIES = [
    { id: 'films', title: 'Полнометражные', q: 'collection:feature_films' },
    { id: 'comedy', title: 'Комедии', q: 'collection:Comedy_Films' },
    { id: 'horror', title: 'Ужасы и фантастика', q: 'collection:SciFi_Horror' },
    { id: 'noir', title: 'Нуар', q: 'collection:Film_Noir' },
    { id: 'western', title: 'Вестерны', q: 'collection:feature_films AND subject:(western OR westerns)' },
    { id: 'silent', title: 'Немое кино', q: 'collection:silent_films' },
    { id: 'cartoons', title: 'Мультфильмы', q: 'collection:(classic_cartoons OR vintage_cartoons OR animationandcartoons)' },
    { id: 'soviet', title: 'Русское и советское', q: '(language:(rus OR russian) OR subject:(soviet OR ussr))' },
    { id: 'prelinger', title: 'Хроника и учебные', q: 'collection:prelinger' }
  ];

  var SORTS = [
    { id: 'downloads desc', title: 'Популярные' },
    { id: 'publicdate desc', title: 'Недавно добавленные' },
    { id: 'year desc', title: 'Сначала новые' },
    { id: 'year asc', title: 'Сначала старые' }
  ];

  var YEARS = [
    { title: 'Все годы', from: 0, to: 0 },
    { title: '1960–1975', from: 1960, to: 1975 },
    { title: '1950-е', from: 1950, to: 1959 },
    { title: '1940-е', from: 1940, to: 1949 },
    { title: '1930-е', from: 1930, to: 1939 },
    { title: '1920-е', from: 1920, to: 1929 },
    { title: 'До 1920', from: 1888, to: 1919 }
  ];

  var ICON = '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
    '<path d="M3 8.2L12 3l9 5.2" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' +
    '<path d="M5.5 10.5v7M10 10.5v7M14 10.5v7M18.5 10.5v7M3 20.5h18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

  /* ---------- Утилиты ---------- */

  function first(value) {
    return Array.isArray(value) ? value[0] : value;
  }

  function text(value) {
    if (Array.isArray(value)) value = value.join(', ');
    return value === undefined || value === null ? '' : String(value);
  }

  // Описания в архиве приходят с HTML. DOMParser не выполняет скрипты и не грузит картинки
  function plain(value) {
    var html = (Array.isArray(value) ? value.join('\n') : text(value)).replace(/<br\s*\/?>|<\/p>|<\/div>/gi, '\n');
    var doc = new DOMParser().parseFromString(html, 'text/html');
    return (doc.body.textContent || '').replace(/[ \t\u00a0]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
  }

  function findBy(list, key, value) {
    for (var i = 0; i < list.length; i++) if (list[i][key] === value) return list[i];
    return null;
  }

  function normalize(title) {
    return text(title).toLowerCase().replace(/\(.*?\)/g, ' ').replace(/^(the|a|an) /, '').replace(/[^a-z0-9\u0400-\u04ff]+/g, '');
  }

  function toItem(doc) {
    return {
      id: first(doc.identifier),
      title: text(first(doc.title)) || first(doc.identifier),
      year: parseInt(first(doc.year), 10) || 0
    };
  }

  function poster(id) {
    return BASE + 'services/img/' + encodeURIComponent(id);
  }

  function fileUrl(id, name, cors) {
    return BASE + (cors ? 'cors/' : 'download/') + encodeURIComponent(id) + '/' + name.split('/').map(encodeURIComponent).join('/');
  }

  function duration(seconds) {
    var min = Math.round(seconds / 60);
    if (min < 1) return Math.round(seconds) + ' сек';
    return min < 60 ? min + ' мин' : Math.floor(min / 60) + ' ч ' + (min % 60) + ' мин';
  }

  function timeline(id, key) {
    return Lampa.Timeline.view(Lampa.Utils.hash('internet_archive|' + id + '|' + key));
  }

  /* ---------- Избранное и история ---------- */

  function readList(key) {
    var list = Lampa.Storage.get(key, '[]');
    return Array.isArray(list) ? list : [];
  }

  function inList(key, id) {
    return !!findBy(readList(key), 'id', id);
  }

  function removeFromList(key, id) {
    Lampa.Storage.set(key, readList(key).filter(function (i) { return i.id !== id; }));
  }

  function addToList(key, item) {
    var list = readList(key).filter(function (i) { return i.id !== item.id; });
    list.unshift(item);
    Lampa.Storage.set(key, list.slice(0, 200));
  }

  /* ---------- API ---------- */

  function Api() {
    var network = new Lampa.Reguest();
    network.timeout(25000);

    function json(url, success, fail, retry) {
      network.silent(url, function (data) {
        // Поиск архива иногда разово отвечает {"error": ...} с кодом 200
        if (data && !data.error) success(data);
        else if (retry) json(url, success, fail, false);
        else fail();
      }, function () {
        if (retry) json(url, success, fail, false);
        else fail();
      }, false, { dataType: 'json' });
    }

    this.list = function (params, success, fail) {
      var query = FILTER;
      if (params.query) query += ' AND ' + params.query;
      if (params.from) query += ' AND year:[' + params.from + ' TO ' + params.to + ']';

      var url = BASE + 'advancedsearch.php?q=' + encodeURIComponent(query) +
        '&fl[]=identifier&fl[]=title&fl[]=year&sort[]=' + encodeURIComponent(params.sort || SORTS[0].id) +
        '&rows=' + (params.rows || PAGE) + '&page=' + (params.page || 1) + '&output=json';

      json(url, function (data) {
        var response = data.response || {};
        success({ items: (response.docs || []).map(toItem), total: response.numFound || 0 });
      }, fail, true);
    };

    this.meta = function (id, success, fail) {
      json(BASE + 'metadata/' + encodeURIComponent(id), function (data) {
        if (data.metadata && data.files) success(data);
        else fail();
      }, fail, true);
    };

    this.tmdb = function (title, year, success, fail) {
      if (!Lampa.TMDB || !Lampa.TMDB.api || !Lampa.TMDB.key) return fail();
      json(Lampa.TMDB.api('search/movie?api_key=' + Lampa.TMDB.key() + '&language=ru&include_adult=false&query=' +
        encodeURIComponent(title) + (year ? '&year=' + year : '')), function (data) {
        success(data.results || []);
      }, fail, false);
    };

    // Превращает запрос человека в запрос к архиву. Названия там английские, русские переводим через TMDB
    this.resolve = function (value, done) {
      var words = value.replace(/[^0-9A-Za-z\u00c0-\u024f\u0400-\u04ff]+/g, ' ').trim().split(' ').filter(function (word) {
        return word && !/^(and|or|not|to)$/i.test(word);
      }).join(' AND ');
      var plainQuery = words ? '(title:(' + words + ') OR creator:(' + words + ') OR subject:(' + words + '))' : '';

      if (!plainQuery || !/[\u0400-\u04ff]/.test(value)) return done(plainQuery);

      this.tmdb(value, 0, function (results) {
        var titles = [];
        results.forEach(function (movie) {
          var year = parseInt(movie.release_date, 10);
          var name = text(movie.original_title).replace(/["\\]/g, ' ').trim();
          if (year && year <= MAX_YEAR && name && titles.indexOf(name) < 0) titles.push(name);
        });
        titles = titles.slice(0, 6).map(function (name) { return 'title:"' + name + '"'; });
        done('(' + titles.concat(plainQuery).join(' OR ') + ')');
      }, function () { done(plainQuery); });
    };

    this.clear = function () { network.clear(); };
  }

  /* ---------- Разбор файлов ---------- */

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

  /* ---------- Общее для экранов ---------- */

  function bindController(scroll, getLast, onToggle) {
    Lampa.Controller.add('content', {
      toggle: function () {
        if (onToggle) onToggle();
        Lampa.Controller.collectionSet(scroll.render());
        var last = getLast();
        Lampa.Controller.collectionFocus(last && document.body.contains(last) ? last : false, scroll.render());
      },
      left: function () {
        if (Navigator.canmove('left')) Navigator.move('left');
        else Lampa.Controller.toggle('menu');
      },
      right: function () { Navigator.move('right'); },
      up: function () {
        if (Navigator.canmove('up')) Navigator.move('up');
        else Lampa.Controller.toggle('head');
      },
      down: function () { if (Navigator.canmove('down')) Navigator.move('down'); },
      back: function () { Lampa.Activity.backward(); }
    });
    Lampa.Controller.toggle('content');
  }

  function toContent() { Lampa.Controller.toggle('content'); }

  function choose(title, items, onSelect) {
    Lampa.Select.show({
      title: title,
      items: items,
      onSelect: function (item) { toContent(); onSelect(item); },
      onBack: toContent
    });
  }

  function openCatalog(params) {
    var activity = { url: '', title: NAME, component: CATALOG, page: 1 };
    for (var key in params) activity[key] = params[key];
    Lampa.Activity.push(activity);
  }

  function openDetail(item) {
    Lampa.Activity.push({ url: '', title: item.title, component: DETAIL, ia_item: item, page: 1 });
  }

  function askSearch() {
    Lampa.Input.edit({ title: 'Поиск в ' + NAME, value: '', free: true, nosave: true }, function (value) {
      toContent();
      value = text(value).trim();
      if (value) openCatalog({ title: NAME + ' — ' + value, ia_query: value });
    });
  }

  /* ---------- Каталог ---------- */

  function Catalog(object) {
    var self = this;
    var api = new Api();
    var scroll = new Lampa.Scroll({ mask: true, over: true, step: 300 });
    var root = $('<div class="ia-catalog"></div>');
    var bar = $('<div class="ia-bar"></div>');
    var status = $('<div class="ia-status"></div>');
    var grid = $('<div class="ia-grid"></div>');

    var mode = object.ia_list || (object.ia_query ? 'search' : 'category');
    var category = findBy(CATEGORIES, 'id', object.ia_category) || CATEGORIES[0];
    var sort = findBy(SORTS, 'id', Lampa.Storage.get(KEY_SORT, SORTS[0].id)) || SORTS[0];
    var years = YEARS[0];
    var query = null;
    var page = 0;
    var ended = false;
    var loading = false;
    // После ошибки сами не повторяем, иначе прокрутка будет слать запросы без остановки
    var failed = false;
    var destroyed = false;
    var last = null;
    var seen = {};
    // Номер загрузки: ответы от прошлых фильтров отбрасываем
    var ticket = 0;

    function button(title, action) {
      var item = $('<div class="ia-button selector"></div>').text(title);
      item.on('hover:enter', action).on('hover:focus', function () {
        last = item[0];
        scroll.update(item, true);
      });
      bar.append(item);
      return item;
    }

    function buildBar() {
      if (mode !== 'category' && mode !== 'search') return;
      button('Поиск', askSearch);

      if (mode === 'category') {
        var categoryButton = button(category.title, function () {
          choose('Раздел', CATEGORIES.map(function (c) {
            return { title: c.title, value: c, selected: c === category };
          }), function (item) {
            category = item.value;
            object.ia_category = item.value.id;
            categoryButton.text(item.value.title);
            reload();
          });
        });
      }

      var sortButton = button(sort.title, function () {
        choose('Сортировка', SORTS.map(function (s) {
          return { title: s.title, value: s, selected: s === sort };
        }), function (item) {
          sort = item.value;
          Lampa.Storage.set(KEY_SORT, sort.id);
          sortButton.text(sort.title);
          reload();
        });
      });

      var yearButton = button(years.title, function () {
        choose('Годы', YEARS.map(function (y) {
          return { title: y.title, value: y, selected: y === years };
        }), function (item) {
          years = item.value;
          yearButton.text(years.title);
          reload();
        });
      });

      if (mode === 'category') {
        button('Избранное', function () { openCatalog({ title: NAME + ' — Избранное', ia_list: KEY_FAVORITE }); });
        button('История', function () { openCatalog({ title: NAME + ' — История', ia_list: KEY_HISTORY }); });
      }
    }

    function card(item) {
      var html = $('<div class="ia-card selector"><div class="ia-card__view"><img class="ia-card__img" alt=""></div>' +
        '<div class="ia-card__title"></div><div class="ia-card__year"></div></div>');
      html.find('.ia-card__title').text(item.title);
      html.find('.ia-card__year').text(item.year || '');

      var img = html.find('img')[0];
      img.onload = function () { html.addClass('ia-card--loaded'); };
      img.onerror = function () { img.onerror = null; img.src = './img/img_broken.svg'; };
      img.src = poster(item.id);

      if (item.file) html.find('.ia-card__view').append(Lampa.Timeline.render(timeline(item.id, item.file)));

      html.on('hover:focus', function () {
        last = html[0];
        scroll.update(html, true);
        // Подгружаем заранее, пока до конца пара рядов
        if (grid.children().length - html.index() <= 14) load();
      }).on('hover:hover hover:touch', function () {
        last = html[0];
      }).on('hover:enter', function () {
        last = html[0];
        openDetail(item);
      }).on('hover:long', function () {
        if (mode !== KEY_FAVORITE && mode !== KEY_HISTORY) return;
        choose(item.title, [{ title: 'Убрать из списка' }], function () {
          removeFromList(mode, item.id);
          reload();
        });
      });
      return html;
    }

    function append(items) {
      items.forEach(function (item) {
        // В каталоге один фильм часто загружен много раз. В поиске показываем все копии
        var key = mode === 'category' ? normalize(item.title) + item.year : item.id;
        if (seen[key]) return;
        seen[key] = true;
        grid.append(card(item));
      });
    }

    function refocus() {
      if (!destroyed && self.activity && Lampa.Activity.active().activity === self.activity &&
        Lampa.Controller.enabled().name === 'content') toContent();
    }

    function setLoading(value) {
      loading = value;
      if (self.activity) self.activity.loader(value && page === 0);
    }

    function fail(message) {
      setLoading(false);
      failed = true;
      status.empty().removeClass('hide').append($('<div></div>').text(message));
      var again = $('<div class="ia-button selector">Повторить</div>');
      again.on('hover:enter', function () { failed = false; last = null; load(); }).on('hover:focus', function () { last = again[0]; scroll.update(again, true); });
      status.append(again);
      if (!grid.children().length) last = again[0];
      refocus();
    }

    function load() {
      if (loading || ended || failed || destroyed) return;
      var current = ticket;
      status.addClass('hide').empty();
      setLoading(true);

      function request() {
        api.list({ query: query, sort: sort.id, page: page + 1, from: years.from, to: years.to }, function (data) {
          if (destroyed || current !== ticket) return;
          page++;
          ended = page * PAGE >= data.total || !data.items.length;
          var before = grid.children().length;
          append(data.items);
          setLoading(false);
          if (!grid.children().length) {
            status.removeClass('hide').text(mode === 'search' ? 'Ничего не нашлось. Попробуйте оригинальное название на английском.' : 'Здесь пусто. Попробуйте другие годы.');
          }
          refocus();
          // Страница могла целиком состоять из повторов
          if (!ended && grid.children().length - before < 7) load();
        }, function () {
          if (destroyed || current !== ticket) return;
          fail('Internet Archive не отвечает. Проверьте интернет и попробуйте ещё раз.');
        });
      }

      if (mode === 'category') {
        query = category.q;
        request();
      } else if (query === null) {
        api.resolve(object.ia_query, function (resolved) {
          if (destroyed || current !== ticket) return;
          query = resolved;
          if (!query) {
            ended = true;
            setLoading(false);
            status.removeClass('hide').text('Введите название фильма или имя.');
            return refocus();
          }
          request();
        });
      } else request();
    }

    function reload() {
      ticket++;
      api.clear();
      page = 0;
      seen = {};
      ended = false;
      failed = false;
      loading = false;
      grid.empty();
      status.addClass('hide').empty();

      if (mode === 'category' || mode === 'search') return load();

      ended = true;
      append(readList(mode));
      if (!grid.children().length) {
        status.removeClass('hide').text(mode === KEY_FAVORITE ? 'В избранном пока пусто.' : 'Вы ещё ничего не смотрели.');
      }
      refocus();
    }

    this.create = function () {
      buildBar();
      root.append(bar).append(grid).append(status);
      scroll.append(root);
      scroll.minus();
      scroll.onEnd = load;
      reload();
      return this.render();
    };

    this.start = function () {
      // После просмотра или удаления из избранного список мог измениться
      if (this.opened && (mode === KEY_FAVORITE || mode === KEY_HISTORY)) reload();
      this.opened = true;
      bindController(scroll, function () { return last; });
    };

    this.render = function (js) { return scroll.render(js); };
    this.pause = function () {};
    this.stop = function () {};
    this.destroy = function () {
      destroyed = true;
      api.clear();
      scroll.destroy();
      root.remove();
    };
  }

  /* ---------- Карточка фильма ---------- */

  function Detail(object) {
    var self = this;
    var api = new Api();
    var scroll = new Lampa.Scroll({ mask: true, over: true, step: 250 });
    var root = $('<div class="ia-detail"></div>');
    var item = object.ia_item || {};
    var videos = [];
    var last = null;
    var destroyed = false;

    function selector(html, action) {
      html.on('hover:enter', action).on('hover:focus', function () {
        last = html[0];
        scroll.update(html, true);
      }).on('hover:hover hover:touch', function () { last = html[0]; });
      return html;
    }

    function play(index) {
      var playlist = videos.map(function (video) {
        return {
          title: videos.length > 1 ? video.title : item.title,
          url: video.url,
          quality: Lampa.Arrays.clone(video.quality),
          subtitles: video.subtitles.length ? Lampa.Arrays.clone(video.subtitles) : undefined,
          timeline: timeline(item.id, video.key)
        };
      });

      addToList(KEY_HISTORY, { id: item.id, title: item.title, year: item.year, file: videos[index].key });

      var start = Lampa.Arrays.clone(playlist[index]);
      start.timeline = playlist[index].timeline;
      if (playlist.length > 1) start.playlist = playlist;
      Lampa.Player.play(start);
      Lampa.Player.playlist(playlist);
    }

    function lastIndex() {
      var saved = findBy(readList(KEY_HISTORY), 'id', item.id);
      for (var i = 0; saved && i < videos.length; i++) if (videos[i].key === saved.file) return i;
      return 0;
    }

    function playTitle() {
      var percent = videos.length ? timeline(item.id, videos[lastIndex()].key).percent : 0;
      return percent > 0 && percent < 95 ? 'Продолжить' : 'Смотреть';
    }

    function build(data) {
      var meta = data.metadata;
      videos = parseFiles(item.id, data.files);
      item = {
        id: item.id,
        title: text(first(meta.title)) || item.title,
        year: parseInt(first(meta.year), 10) || parseInt(first(meta.date), 10) || item.year
      };

      root.html('<div class="ia-detail__top"><div class="ia-detail__poster"><img alt=""></div><div class="ia-detail__body">' +
        '<div class="ia-detail__title"></div><div class="ia-detail__original"></div><div class="ia-detail__info"></div>' +
        '<div class="ia-detail__buttons"></div><div class="ia-detail__text"></div></div></div><div class="ia-files"></div>');

      var longest = videos.reduce(function (max, v) { return Math.max(max, v.length); }, 0);
      var info = [item.year, text(meta.director || meta.creator), longest ? duration(longest) : '',
        videos.length > 1 ? 'файлов: ' + videos.length : ''].filter(Boolean);

      root.find('.ia-detail__title').text(item.title);
      root.find('.ia-detail__info').text(info.join('  •  '));
      root.find('.ia-detail__text').text(plain(meta.description).slice(0, 1500));
      root.find('.ia-detail__poster img').attr('src', poster(item.id));

      var buttons = root.find('.ia-detail__buttons');

      if (videos.length) {
        buttons.append(selector($('<div class="ia-button ia-button--play selector"></div>').text(playTitle()), function () { play(lastIndex()); }));
      } else {
        root.find('.ia-files').append('<div class="ia-status">В этой записи нет видео, которое можно открыть.</div>');
      }

      var favorite = $('<div class="ia-button selector"></div>');
      var favoriteText = function () { favorite.text(inList(KEY_FAVORITE, item.id) ? 'Убрать из избранного' : 'В избранное'); };
      favoriteText();
      buttons.append(selector(favorite, function () {
        if (inList(KEY_FAVORITE, item.id)) removeFromList(KEY_FAVORITE, item.id);
        else addToList(KEY_FAVORITE, { id: item.id, title: item.title, year: item.year });
        favoriteText();
      }));

      if (videos.length > 1) {
        videos.forEach(function (video, index) {
          var row = $('<div class="ia-file selector"><div class="ia-file__title"></div><div class="ia-file__info"></div></div>');
          row.find('.ia-file__title').text(video.title);
          row.find('.ia-file__info').text(duration(video.length) + '  •  ' + Object.keys(video.quality).join(', '));
          row.append(Lampa.Timeline.render(timeline(item.id, video.key)));
          root.find('.ia-files').append(selector(row, function () { play(index); }));
        });
      }

      translate();
    }

    // Русское название, описание и постер, если фильм уверенно нашёлся в TMDB
    function translate() {
      if (!item.year) return;
      var name = item.title.replace(/\(.*?\)/g, ' ').trim();
      api.tmdb(name, item.year, function (results) {
        if (destroyed) return;
        var movie = results.filter(function (m) {
          return Math.abs(parseInt(m.release_date, 10) - item.year) <= 1 &&
            (normalize(m.original_title) === normalize(name) || normalize(m.title) === normalize(name));
        })[0];
        if (!movie) return;

        if (movie.title && normalize(movie.title) !== normalize(name)) {
          root.find('.ia-detail__title').text(movie.title);
          root.find('.ia-detail__original').text(item.title);
        }
        if (movie.overview) root.find('.ia-detail__text').text(movie.overview);
        if (movie.poster_path) {
          var img = root.find('.ia-detail__poster img');
          var preload = new Image();
          preload.onload = function () { img.attr('src', preload.src); };
          preload.src = Lampa.TMDB.image('t/p/w500' + movie.poster_path);
        }
      }, function () {});
    }

    function load() {
      self.activity.loader(true);
      api.meta(item.id, function (data) {
        if (destroyed) return;
        build(data);
        ready();
      }, function () {
        if (destroyed) return;
        root.empty().append('<div class="ia-status">Не удалось открыть запись. Возможно, её удалили из архива или нет связи.</div>');
        root.append(selector($('<div class="ia-button selector">Повторить</div>'), load));
        ready();
      });
    }

    function ready() {
      self.activity.loader(false);
      if (Lampa.Activity.active().activity === self.activity && Lampa.Controller.enabled().name === 'content') toContent();
    }

    this.create = function () {
      scroll.append(root);
      scroll.minus();
      load();
      return this.render();
    };

    this.start = function () {
      bindController(scroll, function () { return last; }, function () {
        // Сюда попадаем и после закрытия плеера
        if (videos.length) root.find('.ia-button--play').text(playTitle());
      });
    };

    this.render = function (js) { return scroll.render(js); };
    this.pause = function () {};
    this.stop = function () {};
    this.destroy = function () {
      destroyed = true;
      api.clear();
      scroll.destroy();
      root.remove();
    };
  }

  /* ---------- Общий поиск Lampa ---------- */

  function addSearch() {
    if (!Lampa.Search || !Lampa.Search.addSource) return;
    var api = new Api();

    Lampa.Search.addSource({
      title: NAME,
      search: function (params, oncomplete) {
        var value = params.query;
        try { value = decodeURIComponent(value); } catch (e) { /* уже раскодирован */ }

        api.resolve(value, function (query) {
          if (!query) return oncomplete([]);
          api.list({ query: query, rows: 20 }, function (data) {
            if (!data.items.length) return oncomplete([]);
            oncomplete([{
              title: NAME,
              total: data.total,
              total_pages: 1,
              results: data.items.map(function (item) {
                return {
                  id: item.id, title: item.title, original_title: item.title,
                  release_date: item.year ? item.year + '-01-01' : '', release_year: item.year || '',
                  img: poster(item.id), poster: poster(item.id), source: 'internet_archive', ia_item: item
                };
              })
            }]);
          }, function () { oncomplete([]); });
        });
      },
      onCancel: function () { api.clear(); },
      onSelect: function (params, close) {
        close();
        openDetail(params.element.ia_item);
      },
      params: { lazy: true }
    });
  }

  /* ---------- Запуск ---------- */

  function addStyle() {
    $('head').append('<style id="internet-archive-style">' +
      '.ia-catalog,.ia-detail{padding:1.5em;}' +
      '.ia-bar,.ia-detail__buttons{display:flex;flex-wrap:wrap;margin:0 -.4em 1em;}' +
      '.ia-button{display:inline-block;padding:.6em 1.1em;margin:0 .4em .8em;border-radius:.4em;background:rgba(255,255,255,.12);font-size:1.2em;cursor:pointer;}' +
      '.ia-button.focus,.ia-button.hover{background:#fff;color:#000;}' +
      '.ia-grid{display:flex;flex-wrap:wrap;margin:0 -.7em;}' +
      '.ia-card{width:16.666%;padding:.7em;box-sizing:border-box;cursor:pointer;}' +
      '.ia-card__view{position:relative;padding-bottom:75%;border-radius:.6em;background:rgba(255,255,255,.08);}' +
      '.ia-card__img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;border-radius:.6em;opacity:0;}' +
      '.ia-card--loaded .ia-card__img{opacity:1;}' +
      '.ia-card.focus .ia-card__view:after{content:"";position:absolute;left:-.4em;top:-.4em;right:-.4em;bottom:-.4em;border:.25em solid #fff;border-radius:.9em;}' +
      '.ia-card .time-line{position:absolute;left:.5em;right:.5em;bottom:.5em;}' +
      '.ia-card__title{margin-top:.7em;font-size:1.1em;line-height:1.25;max-height:2.5em;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;}' +
      '.ia-card__year{opacity:.6;margin-top:.2em;}' +
      '.ia-status{padding:1em 0;font-size:1.3em;opacity:.85;}' +
      '.ia-status .ia-button{margin:1em 0 0;font-size:1em;}' +
      '.ia-detail__top{display:flex;}' +
      '.ia-detail__poster{width:20em;flex-shrink:0;margin-right:2em;}' +
      '.ia-detail__poster img{width:100%;border-radius:.8em;display:block;}' +
      '.ia-detail__body{flex-grow:1;min-width:0;}' +
      '.ia-detail__title{font-size:2.6em;font-weight:600;line-height:1.15;}' +
      '.ia-detail__original{font-size:1.3em;opacity:.6;margin-top:.3em;}' +
      '.ia-detail__info{font-size:1.2em;opacity:.8;margin:.8em 0 1.2em;}' +
      '.ia-detail__text{font-size:1.2em;line-height:1.5;max-width:50em;white-space:pre-line;opacity:.9;}' +
      '.ia-files{margin-top:1.5em;}' +
      '.ia-file{padding:1em 1.2em;margin-bottom:.7em;border-radius:.5em;background:rgba(255,255,255,.08);cursor:pointer;}' +
      '.ia-file.focus{background:#fff;color:#000;}' +
      '.ia-file__title{font-size:1.2em;word-break:break-word;}' +
      '.ia-file__info{opacity:.65;margin-top:.3em;}' +
      '.ia-file .time-line{margin-top:.6em;}' +
      '@media (max-width:767px){.ia-card{width:33.333%;}.ia-detail__top{display:block;}.ia-detail__poster{width:12em;margin:0 0 1.2em;}.ia-detail__title{font-size:1.8em;}}' +
      '</style>');
  }

  function addMenu() {
    var menu = $('.menu .menu__list').eq(0);
    if (!menu.length || menu.find('[data-action="internet_archive"]').length) return;
    var item = $('<li class="menu__item selector" data-action="internet_archive"><div class="menu__ico">' + ICON +
      '</div><div class="menu__text">' + NAME + '</div></li>');
    item.on('hover:enter', function () { openCatalog(); });
    menu.append(item);
  }

  function start() {
    if (window.internet_archive_started) return;
    window.internet_archive_started = true;

    Lampa.Component.add(CATALOG, Catalog);
    Lampa.Component.add(DETAIL, Detail);
    addStyle();
    addMenu();
    addSearch();
    console.log(NAME, 'plugin v' + VERSION);
  }

  if (window.appready) start();
  else Lampa.Listener.follow('app', function (event) {
    if (event.type === 'ready') start();
  });
})();
