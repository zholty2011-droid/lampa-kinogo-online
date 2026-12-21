[... earlier output omitted: 635 lines, 22730 characters dropped from the start ...]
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
      '.kgo-ep-bar > i{display:block;height:100%;background:#2ea043;}';
    $('head').append('<style id="kinogo-online-plugin-styles">' + css + '</style>');
  }

  // ---------------------------------------------------------------------------
  // Catalog Component (Sidebar «KinoGo»: Categories, Pagination, Search)
  // ---------------------------------------------------------------------------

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

      var modeLabel = getCatalogMode() === 'tmdb' ? 'TMDB → Плеер 1' : getMirror().replace(/^https?:\/\//, '');
      bar.append('<div class="kgo-status">' + escapeHtml(modeLabel) + ' · стр. ' + currentPage + '</div>');
    }

    function renderCategories() {
      catsBox.empty();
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
          var badgeLeft = item.isSeries ? '<div class="kgo-badge kgo-badge-left">Сериал</div>' : '';
          var badgeRight = item.rating ? '<div class="kgo-badge">' + escapeHtml(item.rating) + '</div>' : '';
          var posterHtml = item.poster ? '<img src="' + escapeHtml(item.poster) + '" alt="">' : '';
          var card = $(
            '<div class="kgo-card selector">' +
              '<div class="kgo-card-inner">' +
                '<div class="kgo-poster-box">' + posterHtml + badgeLeft + badgeRight + '</div>' +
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

    this.create = function () {
      renderCategories();
      renderBar();
      loadCatalog(1, false);
      return this.render();
    };

    this.start = function () {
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

    function getTimelineHash(seasonNum, episodeNum) {
      var key = PLUGIN_ID + '_' + (metaId || (embedData && embedData.id) || metaTitle) + '_s' + seasonNum + '_e' + episodeNum;
      return Lampa.Utils && typeof Lampa.Utils.hash === 'function' ? Lampa.Utils.hash(key) : key;
    }

    function getWatchedPercent(hash) {
      if (!Lampa.Timeline || typeof Lampa.Timeline.view !== 'function') return 0;
      var view = Lampa.Timeline.view(hash);
      return view && view.percent ? Math.min(100, Math.max(0, Math.round(view.percent))) : 0;
    }

    function renderBar() {
      bar.empty();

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
      var pct = getWatchedPercent(hash);
      var voiceSub = embedData.audio && embedData.audio.length
        ? ('Аудиодорожки: ' + embedData.audio.slice(0, 5).join(', '))
        : 'HLS-поток (Авто качество)';

      var row = $(
        '<div class="kgo-ep selector">' +
          '<div class="kgo-ep-main">' +
            '<div class="kgo-ep-title">Смотреть: ' + escapeHtml(title) + '</div>' +
            '<div class="kgo-ep-sub">' + escapeHtml(voiceSub) + '</div>' +
            (pct > 0 ? '<div class="kgo-ep-bar"><i style="width:' + pct + '%"></i></div>' : '') +
          '</div>' +
          '<div class="kgo-ep-right">' + (pct > 0 ? (pct + '%') : 'HLS') + '</div>' +
        '</div>'
      );

      row.on('hover:focus', function () { lastFocused = this; scroll.update($(this), true); });
      row.on('hover:enter', function () {
        var playObj = buildPlayObject(title, embedData.hls, embedData.subtitles, hash);
        Lampa.Player.play(playObj);
        Lampa.Player.playlist([playObj]);
      });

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
          var btn = $('<div class="kgo-btn selector' + (isAct ? ' active' : '') + '">' + escapeHtml(seasonObj.title) + ' (' + seasonObj.episodes.length + ')</div>');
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

      for (var i = 0; i < eps.length; i++) {
        (function (ep, idx) {
          var hash = getTimelineHash(ep.season, ep.episode);
          var pct = getWatchedPercent(hash);
          var epTitle = 'Серия ' + ep.episode;
          var fullTitle = baseTitle + ' — S' + ep.season + 'E' + ep.episode;
          var subInfo = ep.audio && ep.audio.length
            ? ('Озвучки: ' + ep.audio.slice(0, 4).join(', '))
            : 'HLS';

          var row = $(
            '<div class="kgo-ep selector">' +
              '<div class="kgo-ep-main">' +
                '<div class="kgo-ep-title">' + escapeHtml(epTitle) + '</div>' +
                '<div class="kgo-ep-sub">' + escapeHtml(subInfo) + '</div>' +
                (pct > 0 ? '<div class="kgo-ep-bar"><i style="width:' + pct + '%"></i></div>' : '') +
              '</div>' +
              '<div class="kgo-ep-right">' + (pct > 0 ? (pct + '%') : 'HLS') + '</div>' +
            '</div>'
          );

          row.on('hover:focus', function () { lastFocused = this; scroll.update($(this), true); });
          row.on('hover:enter', function () {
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

          episodesBox.append(row);
        })(eps[i], i);
      }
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
        loadFromKinogoPage(object.kinogo_url);
      } else if (object.movie) {
        var m = object.movie;
        metaTitle = m.title || m.name || m.original_title || m.original_name || '';
        metaPoster = m.poster_path ? tmdbPoster(m.poster_path) : (m.img || '');
        metaDesc = m.overview || '';
        metaId = m.imdb_id || m.kinopoisk_id || m.id || metaTitle;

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
