(function () {
    'use strict';

    // Kinozed для Lampa
    // Открывает страницы Kinozed во встроенном iframe.
    // Сам видеопоток сайт выбирает самостоятельно.

    if (window.plugin_kinozed_ready) return;
    window.plugin_kinozed_ready = true;

    var PLUGIN_ID = 'kinozed_viewer';
    var FILM_URL = 'https://hd.kinozed.org/movie/hrustalnoe-ozero-2026/';
    var SOURCES = [
        { title: 'Основная страница', url: FILM_URL },
        { title: 'Плеер 2', url: FILM_URL + 'player-2/' },
        { title: 'Плеер для Европы', url: FILM_URL + 'player-usa/' }
    ];

    function notify(message) {
        if (window.Lampa && Lampa.Noty && Lampa.Noty.show) Lampa.Noty.show(message);
    }

    function KinozedScreen() {
        var root = $('<div class="kinozed-screen"></div>');
        var frame = null;
        var destroyed = false;
        var style = $('<style>' +
            '.kinozed-screen{width:100%;height:100%;box-sizing:border-box;padding:1.5em;}' +
            '.kinozed-head{font-size:1.5em;font-weight:600;margin:0 0 .4em;}' +
            '.kinozed-note{opacity:.7;font-size:.9em;margin:0 0 1.2em;}' +
            '.kinozed-actions{display:flex;flex-wrap:wrap;gap:.7em;margin-bottom:1em;}' +
            '.kinozed-action{padding:.8em 1.1em;border-radius:.35em;background:rgba(255,255,255,.10);border:2px solid transparent;cursor:pointer;font-size:1em;}' +
            '.kinozed-action.focus,.kinozed-action:focus{border-color:#fff;background:rgba(255,255,255,.2);}' +
            '.kinozed-frame-wrap{height:calc(100% - 8em);min-height:18em;background:#000;border-radius:.35em;overflow:hidden;}' +
            '.kinozed-frame{width:100%;height:100%;border:0;background:#000;}' +
            '.kinozed-hint{opacity:.65;font-size:.82em;margin-top:.7em;}' +
            '</style>');

        function openSource(source) {
            if (destroyed || !frame) return;
            frame.attr('src', source.url);
            root.find('.kinozed-current').text('Открыто: ' + source.title);
        }

        function renderPage() {
            root.empty();
            root.append(style);
            root.append('<div class="kinozed-head">Хрустальное озеро (2026)</div>');
            root.append('<div class="kinozed-note">Kinozed · выбери страницу или плеер</div>');

            var actions = $('<div class="kinozed-actions"></div>');
            SOURCES.forEach(function (source) {
                var button = $('<div class="kinozed-action selector" tabindex="0"></div>');
                button.text(source.title);
                button.on('hover:enter click', function () { openSource(source); });
                actions.append(button);
            });
            root.append(actions);
            root.append('<div class="kinozed-current">Выбери плеер выше</div>');

            var wrap = $('<div class="kinozed-frame-wrap"></div>');
            frame = $('<iframe class="kinozed-frame" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="no-referrer-when-downgrade"></iframe>');
            frame.attr('src', FILM_URL);
            wrap.append(frame);
            root.append(wrap);
            root.append('<div class="kinozed-hint">Если видео не запускается внутри Lampa, попробуй другой плеер. Доступность зависит от сайта и видеохостинга.</div>');
        }

        this.create = function () { renderPage(); return root; };
        this.start = function () {};
        this.render = function () { return root; };
        this.pause = function () {};
        this.stop = function () {};
        this.destroy = function () {
            destroyed = true;
            if (frame) { frame.attr('src', 'about:blank'); frame.remove(); frame = null; }
            root.remove();
            style.remove();
        };
        this.empty = function () { notify('Не удалось открыть страницу Kinozed'); };
    }

    function addMenuItem() {
        if (!window.Lampa || !Lampa.Component || !Lampa.Activity) return;
        if (Lampa.Component.add) Lampa.Component.add(PLUGIN_ID, KinozedScreen);

        var open = function () {
            Lampa.Activity.push({ url: '', title: 'Kinozed', component: PLUGIN_ID, page: 1 });
        };

        if (Lampa.Menu && typeof Lampa.Menu.addButton === 'function') {
            Lampa.Menu.addButton(
                '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M4 4h16v12H4zM2 18h20v2H2z"/></svg>',
                'Kinozed',
                open
            );
            return;
        }

        var menu = $('.menu .menu__list').eq(0);
        if (menu.length && !menu.find('.kinozed-menu-item').length) {
            var item = $('<li class="menu__item selector kinozed-menu-item">' +
                '<div class="menu__ico"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M4 4h16v12H4zM2 18h20v2H2z"/></svg></div>' +
                '<div class="menu__text">Kinozed</div></li>');
            item.on('hover:enter click', open);
            menu.append(item);
        }
    }

    function init() {
        if (window.Lampa) addMenuItem();
    }

    if (window.appready) init();
    else if (window.Lampa && Lampa.Listener && Lampa.Listener.follow) {
        Lampa.Listener.follow('app', function (event) {
            if (event.type === 'ready') init();
        });
    } else {
        var attempts = 0;
        var wait = setInterval(function () {
            attempts++;
            if (window.Lampa && window.appready) { clearInterval(wait); init(); }
            else if (attempts > 40) clearInterval(wait);
        }, 250);
    }
})();