(function () {
  'use strict';

  if (typeof window !== 'undefined' && window.plugin_kinozed_ready) return;
  if (typeof window !== 'undefined') window.plugin_kinozed_ready = true;

  var PLUGIN_ID = 'kinozed_viewer';
  var PLUGIN_NAME = 'Kinozed';
  var FILM_URL = 'https://hd.kinozed.org/movie/hrustalnoe-ozero-2026/';
  var SOURCES = [
    { title: 'Основная страница', url: FILM_URL },
    { title: 'Плеер 2', url: FILM_URL + 'player-2/' },
    { title: 'Плеер для Европы', url: FILM_URL + 'player-usa/' }
  ];

  var ICON =
    '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
    '<rect x="2.5" y="4" width="19" height="16" rx="2.5" stroke="currentColor" stroke-width="1.8"/>' +
    '<path d="M9.5 8.5L16 12L9.5 15.5V8.5Z" fill="currentColor"/>' +
    '</svg>';

  function KinozedScreen() {
    var root = $('<div class="kinozed-screen"></div>');
    var frame = null;
    var lastFocused = null;

    var style = $('<style>' +
      '.kinozed-screen{width:100%;height:100%;box-sizing:border-box;padding:1.5em;overflow:auto;}' +
      '.kinozed-head{font-size:1.5em;font-weight:600;margin:0 0 .4em;}' +
      '.kinozed-note{opacity:.7;font-size:.9em;margin:0 0 1.2em;}' +
      '.kinozed-actions{display:flex;flex-wrap:wrap;gap:.7em;margin-bottom:1em;}' +
      '.kinozed-action{padding:.8em 1.1em;border-radius:.35em;background:rgba(255,255,255,.10);border:2px solid transparent;cursor:pointer;font-size:1em;}' +
      '.kinozed-action.focus{border-color:#fff;background:rgba(255,255,255,.2);}' +
      '.kinozed-frame-wrap{height:65vh;min-height:18em;background:#000;border-radius:.35em;overflow:hidden;}' +
      '.kinozed-frame{width:100%;height:100%;border:0;background:#000;}' +
      '.kinozed-hint{opacity:.65;font-size:.82em;margin-top:.7em;}' +
      '</style>');

    function selectSource(source) {
      if (!frame) return;
      frame.attr('src', source.url);
      root.find('.kinozed-current').text('Открыто: ' + source.title);
    }

    function create() {
      root.empty();
      root.append(style);
      root.append('<div class="kinozed-head">Хрустальное озеро (2026)</div>');
      root.append('<div class="kinozed-note">Выбери страницу или альтернативный плеер</div>');

      var actions = $('<div class="kinozed-actions"></div>');
      SOURCES.forEach(function (source) {
        var button = $('<div class="kinozed-action selector"></div>');
        button.text(source.title);
        // Не вызывать здесь collectionFocus: он сам шлёт hover:focus, получится рекурсия
        button.on('hover:focus hover:hover hover:touch', function () {
          lastFocused = this;
        });
        button.on('hover:enter', function () {
          selectSource(source);
        });
        actions.append(button);
      });

      root.append(actions);
      root.append('<div class="kinozed-current">Загружается основная страница…</div>');
      var wrap = $('<div class="kinozed-frame-wrap"></div>');
      frame = $('<iframe class="kinozed-frame" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen></iframe>');
      frame.attr('src', FILM_URL);
      wrap.append(frame);
      root.append(wrap);
      root.append('<div class="kinozed-hint">Если сайт запрещает показ во встроенном окне, iframe останется пустым. Это ограничение самого сайта.</div>');
      return root;
    }

    this.create = create;
    this.start = function () {
      // Без своего контроллера кнопки не получают фокус и пульт не работает
      Lampa.Controller.add('content', {
        toggle: function () {
          Lampa.Controller.collectionSet(root);
          Lampa.Controller.collectionFocus(lastFocused || root.find('.selector')[0], root);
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
        down: function () { Navigator.move('down'); },
        back: function () { Lampa.Activity.backward(); }
      });
      Lampa.Controller.toggle('content');
    };
    this.render = function (js) { return js ? root[0] : root; };
    this.pause = function () {};
    this.stop = function () {};
    this.destroy = function () {
      if (frame) {
        frame.attr('src', 'about:blank');
        frame.remove();
        frame = null;
      }
      root.remove();
      style.remove();
    };
  }

  function startPlugin() {
    if (!window.Lampa || !Lampa.Component || !Lampa.Activity) return;

    Lampa.Component.add(PLUGIN_ID, KinozedScreen);

    var menu = $('.menu .menu__list').eq(0);
    if (!menu.length || menu.find('.menu__item[data-action="' + PLUGIN_ID + '"]').length) return;

    var item = $(
      '<li class="menu__item selector" data-action="' + PLUGIN_ID + '">' +
        '<div class="menu__ico">' + ICON + '</div>' +
        '<div class="menu__text">' + PLUGIN_NAME + '</div>' +
      '</li>'
    );

    item.on('hover:enter', function () {
      Lampa.Activity.push({
        url: '',
        title: PLUGIN_NAME,
        component: PLUGIN_ID,
        page: 1
      });
    });

    menu.append(item);
  }

  if (window.appready) {
    startPlugin();
  } else {
    Lampa.Listener.follow('app', function (event) {
      if (event.type === 'ready') startPlugin();
    });
  }
})();