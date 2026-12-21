[... earlier output omitted: 797 lines, 31323 characters dropped from the start ...]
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
          var watchedBadge = kgoItemWatched(item) ? '<div class="kgo-card-watched">\u2713</div>' : '';
          var card = $(
            '<div class="kgo-card selector">' +
              '<div class="kgo-card-inner">' +
                '<div class="kgo-poster-box">' + posterHtml + badgeLeft + badgeRight + watchedBadge + '</div>' +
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

    this.create = function () {
      renderCategories();
      renderBar();
      loadCatalog(1, false);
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
