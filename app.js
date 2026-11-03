/* ================================================================
   TOP TV - App Vercel (ES5 Puro + Proxy CORS + Auto HTTP)
   ================================================================ */

var APP = {
    state: {
        screen: 'login',
        previousScreen: null,
        credentials: null,
        section: null,
        focus: 0,
        focusElements: [],
        currentStream: null,
        playerState: 'stopped',
        browse: {
            activePanel: 'categories',
            categories: [],
            contents: [],            
            filteredContents: [],    
            allContents: null,       
            allLoading: false,       
            catIndex: 0,
            contentIndex: 0,
            currentCatId: null,
            columnsPerRow: 4,
            searchTerm: '',
            seriesId: null,
            seriesName: null,
            seasons: [],
            episodes: {},
            currentEpisodes: [],
            filteredEpisodes: [],
            seasonIndex: 0,
            episodeIndex: 0,
            seriesPanel: 'seasons',
            seriesSearchTerm: ''
        }
    },

    showScreen: function (name) {
        var screens = document.getElementsByClassName('screen');
        for (var i = 0; i < screens.length; i++) screens[i].className = 'screen';
        var t = document.getElementById('screen-' + name);
        if (t) t.className = 'screen active';
        APP.state.screen = name;
        if (name !== 'browse' && name !== 'series') APP.resetFocus();
    },

    resetFocus: function () {
        APP.state.focus = 0;
        APP.collectFocusables();
        APP.applyFocus();
    },
    collectFocusables: function () {
        var a = document.getElementsByClassName('screen active')[0];
        APP.state.focusElements = [];
        if (!a) return;
        var els = a.getElementsByClassName('focusable');
        for (var i = 0; i < els.length; i++) APP.state.focusElements.push(els[i]);
    },
    applyFocus: function () {
        var els = APP.state.focusElements;
        for (var i = 0; i < els.length; i++) {
            var b = els[i].className.replace(/ ?focused/g, '');
            if (i === APP.state.focus) {
                els[i].className = b + ' focused';
                if (els[i].focus) els[i].focus();
            } else els[i].className = b;
        }
    },
    moveFocus: function (dir) {
        var t = APP.state.focusElements.length;
        if (t === 0) return;
        var i = APP.state.focus;
        if (dir === 'left' || dir === 'up') i--; else i++;
        if (i < 0) i = t - 1;
        if (i >= t) i = 0;
        APP.state.focus = i;
        APP.applyFocus();
    },
    activateFocused: function () {
        var el = APP.state.focusElements[APP.state.focus];
        if (!el) return;
        var a = el.getAttribute('data-action');
        if (a === 'login') APP.doLogin();
        else if (a === 'open-section') APP.openSection(el.getAttribute('data-section'));
    },

    doLogin: function () {
        var s = APP.trim(document.getElementById('input-server').value);
        var u = APP.trim(document.getElementById('input-user').value);
        var p = APP.trim(document.getElementById('input-pass').value);
        var err = document.getElementById('login-error');
        if (!s || !u || !p) { err.innerHTML = 'Preencha todos os campos.'; return; }
        
        // CORREÇÃO: Adiciona http:// se o usuário não digitou
        if (s.indexOf('http') !== 0) { s = 'http://' + s; }
        
        if (s.charAt(s.length - 1) === '/') s = s.substring(0, s.length - 1);
        
        err.innerHTML = 'Conectando...';
        var url = s + '/player_api.php?username=' + encodeURIComponent(u) + '&password=' + encodeURIComponent(p);
        
        APP.httpGet(url, function (text) {
            try {
                var d = JSON.parse(text);
                if (d.user_info && d.user_info.auth == 1) {
                    APP.state.credentials = { server: s, username: u, password: p, userInfo: d.user_info, serverInfo: d.server_info };
                    err.innerHTML = '';
                    document.getElementById('user-info').innerHTML = 'Conectado: ' + u;
                    APP.showScreen('dashboard');
                } else err.innerHTML = 'Usuario ou senha invalidos.';
            } catch (e) { err.innerHTML = 'Resposta invalida do servidor.'; }
        }, function () { err.innerHTML = 'Falha ao conectar. Verifique a URL e a conexão.'; });
    },

    httpGet: function (url, ok, fail) {
        // CORREÇÃO: Trocado allorigins por corsproxy.io
        var proxyUrl = 'https://corsproxy.io/?' + encodeURIComponent(url);
        var x = new XMLHttpRequest();
        x.onreadystatechange = function () {
            if (x.readyState === 4) { 
                if (x.status === 200) {
                    ok(x.responseText); 
                } else {
                    console.log('Erro do Proxy HTTP Status:', x.status);
                    fail(); 
                }
            }
        };
        try { x.open('GET', proxyUrl, true); x.timeout = 30000; x.send(); } catch (e) { fail(); }
    },

    openSection: function (section) {
        APP.state.section = section;
        var titles = { live: 'TV AO VIVO', vod: 'FILMES', series: 'SERIES' };
        document.getElementById('browse-title').innerHTML = titles[section];

        var b = APP.state.browse;
        b.activePanel = 'categories';
        b.catIndex = 0;
        b.contentIndex = 0;
        b.categories = [];
        b.contents = [];
        b.filteredContents = [];
        b.allContents = null;
        b.allLoading = false;
        b.currentCatId = null;
        b.searchTerm = '';

        var si = document.getElementById('search-input');
        if (si) { si.value = ''; si.className = 'search-input'; }
        var sc = document.getElementById('search-count');
        if (sc) sc.innerHTML = '';

        APP.showScreen('browse');
        document.getElementById('categories-list').innerHTML = '<div class="loading-hint">Carregando...</div>';
        document.getElementById('content-grid').innerHTML = '<div class="empty-hint">Aguarde...</div>';

        var actions = { live: 'get_live_categories', vod: 'get_vod_categories', series: 'get_series_categories' };
        var c = APP.state.credentials;
        var url = c.server + '/player_api.php?username=' + encodeURIComponent(c.username) +
                  '&password=' + encodeURIComponent(c.password) + '&action=' + actions[section];

        APP.httpGet(url, function (text) {
            try {
                var cats = JSON.parse(text);
                b.categories = cats;
                APP.renderCategories();
                if (cats && cats.length > 0) {
                    APP.loadCategoryContents(cats[0].category_id, cats[0].category_name, function () {
                        APP.renderContents();
                    });
                } else {
                    document.getElementById('content-grid').innerHTML = '<div class="empty-hint">Sem categorias.</div>';
                }
            } catch (e) {
                document.getElementById('categories-list').innerHTML = '<div class="error-hint">Erro ao ler categorias.</div>';
            }
        }, function () {
            document.getElementById('categories-list').innerHTML = '<div class="error-hint">Falha de rede.</div>';
        });
    },

    renderCategories: function () {
        var b = APP.state.browse;
        var list = document.getElementById('categories-list');
        if (!b.categories || b.categories.length === 0) {
            list.innerHTML = '<div class="empty-hint">Sem categorias.</div>';
            return;
        }
        var html = '';
        for (var i = 0; i < b.categories.length; i++) {
            var cls = 'cat-item';
            if (i === b.catIndex) cls += (b.activePanel === 'categories') ? ' focused' : ' selected';
            else if (b.categories[i].category_id === b.currentCatId) cls += ' selected';
            html += '<div class="' + cls + '" data-idx="' + i + '">' + APP.escape(b.categories[i].category_name) + '</div>';
        }
        list.innerHTML = html;
        var focused = list.getElementsByClassName('focused')[0] || list.getElementsByClassName('selected')[0];
        if (focused && focused.scrollIntoView) focused.scrollIntoView(false);
    },

    loadCategoryContents: function (catId, catName, cb) {
        var b = APP.state.browse;
        b.currentCatId = catId;
        var si = document.getElementById('search-input');
        if (si) { si.value = ''; si.className = 'search-input'; }
        document.getElementById('content-panel-title').innerHTML = APP.escape(catName || 'CONTEUDOS');
        document.getElementById('content-grid').innerHTML = '<div class="loading-hint">Carregando...</div>';

        var actions = { live: 'get_live_streams', vod: 'get_vod_streams', series: 'get_series' };
        var c = APP.state.credentials;
        var url = c.server + '/player_api.php?username=' + encodeURIComponent(c.username) +
                  '&password=' + encodeURIComponent(c.password) +
                  '&action=' + actions[APP.state.section] +
                  '&category_id=' + encodeURIComponent(catId);

        APP.httpGet(url, function (text) {
            try {
                b.contents = JSON.parse(text) || [];
                b.contentIndex = 0;
                if (cb) cb();
            } catch (e) {
                b.contents = [];
                document.getElementById('content-grid').innerHTML = '<div class="error-hint">Erro ao ler conteudo.</div>';
            }
        }, function () {
            b.contents = [];
            document.getElementById('content-grid').innerHTML = '<div class="error-hint">Falha de rede.</div>';
        });
    },

    loadAllContents: function (cb) {
        var b = APP.state.browse;
        if (b.allContents !== null) { if (cb) cb(); return; }
        if (b.allLoading) { if (cb) cb(); return; }
        b.allLoading = true;

        var actions = { live: 'get_live_streams', vod: 'get_vod_streams', series: 'get_series' };
        var c = APP.state.credentials;
        var url = c.server + '/player_api.php?username=' + encodeURIComponent(c.username) +
                  '&password=' + encodeURIComponent(c.password) +
                  '&action=' + actions[APP.state.section];

        APP.httpGet(url, function (text) {
            try { b.allContents = JSON.parse(text) || []; } catch (e) { b.allContents = []; }
            b.allLoading = false;
            if (cb) cb();
        }, function () {
            b.allContents = [];
            b.allLoading = false;
            if (cb) cb();
        });
    },

    renderContents: function () {
        var b = APP.state.browse;
        var grid = document.getElementById('content-grid');
        var sourceList;
        var isGlobalSearch = b.searchTerm && b.searchTerm.length > 0;

        if (isGlobalSearch) {
            if (b.allContents === null || b.allLoading) {
                grid.innerHTML = '<div class="loading-hint">Carregando todos os itens da secao...</div>';
                var sc0 = document.getElementById('search-count');
                if (sc0) sc0.innerHTML = '...';
                return;
            }
            sourceList = b.allContents;
        } else {
            sourceList = b.contents || [];
        }

        var filtered = sourceList;
        if (isGlobalSearch) {
            filtered = [];
            var t = b.searchTerm.toLowerCase();
            for (var k = 0; k < sourceList.length; k++) {
                if ((sourceList[k].name || '').toLowerCase().indexOf(t) !== -1) filtered.push(sourceList[k]);
            }
        }
        b.filteredContents = filtered;

        var sc = document.getElementById('search-count');
        if (sc) {
            if (isGlobalSearch) sc.innerHTML = filtered.length + ' de ' + sourceList.length + ' (todas)';
            else sc.innerHTML = sourceList.length + ' itens';
        }

        if (filtered.length === 0) {
            grid.innerHTML = '<div class="empty-hint">' +
                (isGlobalSearch ? 'Nenhum item encontrado para "' + APP.escape(b.searchTerm) + '".' : 'Nenhum conteudo nesta categoria.') +
                '</div>';
            return;
        }

        if (b.contentIndex >= filtered.length) b.contentIndex = Math.max(0, filtered.length - 1);

        var html = '';
        for (var i = 0; i < filtered.length; i++) {
            var it = filtered[i];
            var id, name, ext, poster;
            if (APP.state.section === 'live') { id = it.stream_id; name = it.name; ext = 'ts'; poster = it.stream_icon || ''; }
            else if (APP.state.section === 'vod') { id = it.stream_id; name = it.name; ext = it.container_extension || 'mp4'; poster = it.stream_icon || ''; }
            else { id = it.series_id; name = it.name; ext = ''; poster = it.cover || ''; }

            var posterHtml = poster
                ? '<div class="content-poster" style="background-image:url(\'' + APP.escape(poster) + '\');"></div>'
                : '<div class="content-poster-placeholder">&#9654;</div>';
            
            var cls = 'content-item';
            if (i === b.contentIndex && b.activePanel === 'content') cls += ' focused';
            
            html += '<div class="' + cls + '" data-idx="' + i + '">' +
                    posterHtml +
                    '<div class="content-label">' + APP.escape(name) + '</div>' +
                    '</div>';
        }
        grid.innerHTML = html;
        var focused = grid.getElementsByClassName('focused')[0];
        if (focused && focused.scrollIntoView) focused.scrollIntoView(false);
    },

    navigateBrowse: function (dir) {
        var b = APP.state.browse;
        if (b.activePanel === 'search') { if (dir === 'down') APP.exitSearch(); return; }
        if (b.activePanel === 'categories') {
            if (dir === 'up' && b.catIndex > 0) { b.catIndex--; APP.renderCategories(); }
            else if (dir === 'down' && b.catIndex < b.categories.length - 1) { b.catIndex++; APP.renderCategories(); }
            else if (dir === 'right' && b.filteredContents.length > 0) {
                b.activePanel = 'content'; b.contentIndex = 0; APP.renderCategories(); APP.renderContents();
            }
        } else {
            var cols = b.columnsPerRow;
            var total = b.filteredContents.length;
            if (total === 0) return;
            if (dir === 'up') {
                if (b.contentIndex >= cols) b.contentIndex -= cols;
                else if (b.contentIndex === 0) { APP.enterSearch(); return; }
                else b.contentIndex = 0;
            } else if (dir === 'down') {
                var next = b.contentIndex + cols;
                if (next < total) b.contentIndex = next;
                else {
                    var col = b.contentIndex % cols;
                    var lastRow = Math.floor((total - 1) / cols) * cols;
                    b.contentIndex = Math.min(lastRow + col, total - 1);
                }
            } else if (dir === 'left') {
                if (b.contentIndex % cols === 0) { b.activePanel = 'categories'; APP.renderCategories(); }
                else b.contentIndex--;
            } else if (dir === 'right') {
                if (b.contentIndex % cols !== cols - 1 && b.contentIndex + 1 < total) b.contentIndex++;
            }
            APP.renderContents();
        }
    },

    enterSearch: function () {
        var b = APP.state.browse;
        b.activePanel = 'search';
        if (b.allContents === null && !b.allLoading) {
            APP.loadAllContents(function () { if (b.searchTerm) APP.renderContents(); });
        }
        APP.renderCategories(); APP.renderContents();
        var si = document.getElementById('search-input');
        if (si) { si.className = 'search-input focused'; try { si.focus(); } catch (e) {} }
    },

    exitSearch: function () {
        var b = APP.state.browse;
        b.activePanel = 'content'; b.contentIndex = 0;
        var si = document.getElementById('search-input');
        if (si) { si.className = 'search-input'; try { si.blur(); } catch (e) {} }
        APP.renderContents();
    },

    onSearchInput: function () {
        var b = APP.state.browse;
        var si = document.getElementById('search-input');
        b.searchTerm = si ? (si.value || '') : '';
        b.contentIndex = 0;
        if (b.searchTerm && b.allContents === null && !b.allLoading) {
            APP.loadAllContents(function () { APP.renderContents(); });
        }
        APP.renderContents();
    },

    activateBrowse: function () {
        var b = APP.state.browse;
        if (b.activePanel === 'search') { APP.exitSearch(); return; }
        if (b.activePanel === 'categories') {
            var cat = b.categories[b.catIndex];
            if (!cat) return;
            APP.renderCategories();
            APP.loadCategoryContents(cat.category_id, cat.category_name, function () {
                b.activePanel = 'content'; b.contentIndex = 0; APP.renderCategories(); APP.renderContents();
            });
        } else {
            var it = b.filteredContents[b.contentIndex];
            if (!it) return;
            if (APP.state.section === 'series') APP.openSeries(it.series_id, it.name);
            else if (APP.state.section === 'live') APP.playItem(it.stream_id, it.name, 'ts');
            else APP.playItem(it.stream_id, it.name, it.container_extension || 'mp4');
        }
    },

    openSeries: function (seriesId, seriesName) {
        var b = APP.state.browse;
        b.seriesId = seriesId; b.seriesName = seriesName;
        b.seasons = []; b.episodes = {}; b.currentEpisodes = []; b.filteredEpisodes = [];
        b.seasonIndex = 0; b.episodeIndex = 0; b.seriesPanel = 'seasons'; b.seriesSearchTerm = '';

        var ssi = document.getElementById('series-search-input');
        if (ssi) { ssi.value = ''; ssi.className = 'search-input'; }
        var ssc = document.getElementById('series-search-count');
        if (ssc) ssc.innerHTML = '';

        document.getElementById('series-title').innerHTML = APP.escape(seriesName);
        APP.showScreen('series');
        document.getElementById('seasons-list').innerHTML = '<div class="loading-hint">Carregando serie...</div>';
        document.getElementById('episodes-grid').innerHTML = '<div class="empty-hint">Aguarde...</div>';

        var c = APP.state.credentials;
        var url = c.server + '/player_api.php?username=' + encodeURIComponent(c.username) +
                  '&password=' + encodeURIComponent(c.password) +
                  '&action=get_series_info&series_id=' + encodeURIComponent(seriesId);

        APP.httpGet(url, function (text) {
            try {
                var data = JSON.parse(text);
                var seasons = data.seasons || [];
                if ((!seasons || seasons.length === 0) && data.episodes) {
                    for (var k in data.episodes) {
                        if (data.episodes.hasOwnProperty(k)) {
                            seasons.push({ season_number: parseInt(k, 10), name: 'Temporada ' + k });
                        }
                    }
                    seasons.sort(function (a, b) { return a.season_number - b.season_number; });
                }
                b.seasons = seasons; b.episodes = data.episodes || {};
                if (!seasons || seasons.length === 0) {
                    document.getElementById('seasons-list').innerHTML = '<div class="empty-hint">Sem temporadas.</div>';
                    return;
                }
                b.seasonIndex = 0; b.seriesPanel = 'seasons';
                APP.renderSeasons();
                APP.renderEpisodes(APP.getSeasonNumber(b.seasons[0], 0));
            } catch (e) {
                document.getElementById('seasons-list').innerHTML = '<div class="error-hint">Erro ao ler serie.</div>';
            }
        }, function () {
            document.getElementById('seasons-list').innerHTML = '<div class="error-hint">Falha de rede.</div>';
        });
    },

    getSeasonNumber: function (season, idx) {
        if (season && season.season_number !== undefined && season.season_number !== null) return season.season_number;
        return idx + 1;
    },

    renderSeasons: function () {
        var b = APP.state.browse;
        var list = document.getElementById('seasons-list');
        var html = '';
        for (var i = 0; i < b.seasons.length; i++) {
            var s = b.seasons[i];
            var num = APP.getSeasonNumber(s, i);
            var label = s.name || ('Temporada ' + num);
            var cls = 'cat-item';
            if (i === b.seasonIndex) cls += (b.seriesPanel === 'seasons') ? ' focused' : ' selected';
            html += '<div class="' + cls + '" data-idx="' + i + '">' + APP.escape(label) + '</div>';
        }
        list.innerHTML = html;
        var f = list.getElementsByClassName('focused')[0] || list.getElementsByClassName('selected')[0];
        if (f && f.scrollIntoView) f.scrollIntoView(false);
    },

    renderEpisodes: function (seasonNumber) {
        var b = APP.state.browse;
        var grid = document.getElementById('episodes-grid');
        var eps = b.episodes[String(seasonNumber)];
        if (!eps) eps = b.episodes[String(b.seasonIndex + 1)] || b.episodes[String(b.seasonIndex)] || [];
        b.currentEpisodes = eps;

        var filtered = eps;
        if (b.seriesSearchTerm) {
            filtered = [];
            var t = b.seriesSearchTerm.toLowerCase();
            for (var k = 0; k < eps.length; k++) {
                var epName = (eps[k].title || ('Episodio ' + (eps[k].episode_num || (k + 1))));
                if (epName.toLowerCase().indexOf(t) !== -1) filtered.push(eps[k]);
            }
        }
        b.filteredEpisodes = filtered;

        var ssc = document.getElementById('series-search-count');
        if (ssc) ssc.innerHTML = b.seriesSearchTerm ? filtered.length + ' de ' + eps.length : eps.length + ' itens';
        document.getElementById('episodes-panel-title').innerHTML = 'EPISODIOS - Temporada ' + seasonNumber;

        if (filtered.length === 0) {
            grid.innerHTML = '<div class="empty-hint">' + (b.seriesSearchTerm ? 'Nenhum episodio encontrado.' : 'Nenhum episodio nesta temporada.') + '</div>';
            return;
        }
        if (b.episodeIndex >= filtered.length) b.episodeIndex = Math.max(0, filtered.length - 1);

        var html = '';
        for (var i = 0; i < filtered.length; i++) {
            var ep = filtered[i];
            var epNum = ep.episode_num || (i + 1);
            var title = ep.title || ('Episodio ' + epNum);
            var poster = (ep.info && ep.info.movie_image) ? ep.info.movie_image : '';
            var posterHtml = poster ? '<div class="content-poster" style="background-image:url(\'' + APP.escape(poster) + '\');"></div>' : '<div class="episodio-badge">E' + epNum + '</div>';
            var cls = 'content-item episodio-card';
            if (i === b.episodeIndex && b.seriesPanel === 'episodes') cls += ' focused';
            html += '<div class="' + cls + '" data-idx="' + i + '">' + posterHtml + '<div class="content-label">' + APP.escape(title) + '</div></div>';
        }
        grid.innerHTML = html;
        var f = grid.getElementsByClassName('focused')[0];
        if (f && f.scrollIntoView) f.scrollIntoView(false);
    },

    enterSeriesSearch: function () {
        var b = APP.state.browse; b.seriesPanel = 'seriesSearch';
        APP.renderSeasons(); APP.renderEpisodes(APP.getSeasonNumber(b.seasons[b.seasonIndex], b.seasonIndex));
        var ssi = document.getElementById('series-search-input');
        if (ssi) { ssi.className = 'search-input focused'; try { ssi.focus(); } catch (e) {} }
    },

    exitSeriesSearch: function () {
        var b = APP.state.browse; b.seriesPanel = 'episodes'; b.episodeIndex = 0;
        var ssi = document.getElementById('series-search-input');
        if (ssi) { ssi.className = 'search-input'; try { ssi.blur(); } catch (e) {} }
        APP.renderEpisodes(APP.getSeasonNumber(b.seasons[b.seasonIndex], b.seasonIndex));
    },

    onSeriesSearchInput: function () {
        var b = APP.state.browse;
        var ssi = document.getElementById('series-search-input');
        b.seriesSearchTerm = ssi ? (ssi.value || '') : '';
        b.episodeIndex = 0;
        APP.renderEpisodes(APP.getSeasonNumber(b.seasons[b.seasonIndex], b.seasonIndex));
    },

    navigateSeries: function (dir) {
        var b = APP.state.browse;
        if (b.seriesPanel === 'seriesSearch') { if (dir === 'down') APP.exitSeriesSearch(); return; }
        if (b.seriesPanel === 'seasons') {
            if (dir === 'up' && b.seasonIndex > 0) {
                b.seasonIndex--; APP.renderSeasons(); b.episodeIndex = 0;
                APP.renderEpisodes(APP.getSeasonNumber(b.seasons[b.seasonIndex], b.seasonIndex));
            } else if (dir === 'down' && b.seasonIndex < b.seasons.length - 1) {
                b.seasonIndex++; APP.renderSeasons(); b.episodeIndex = 0;
                APP.renderEpisodes(APP.getSeasonNumber(b.seasons[b.seasonIndex], b.seasonIndex));
            } else if (dir === 'right') {
                if (b.filteredEpisodes && b.filteredEpisodes.length > 0) {
                    b.seriesPanel = 'episodes'; b.episodeIndex = 0; APP.renderSeasons();
                    APP.renderEpisodes(APP.getSeasonNumber(b.seasons[b.seasonIndex], b.seasonIndex));
                }
            }
        } else {
            var cols = 4; var total = b.filteredEpisodes.length;
            if (total === 0) return;
            if (dir === 'up') {
                if (b.episodeIndex >= cols) b.episodeIndex -= cols;
                else if (b.episodeIndex === 0) { APP.enterSeriesSearch(); return; }
                else b.episodeIndex = 0;
            } else if (dir === 'down') {
                var next = b.episodeIndex + cols;
                if (next < total) b.episodeIndex = next;
                else {
                    var col = b.episodeIndex % cols;
                    var lastRow = Math.floor((total - 1) / cols) * cols;
                    b.episodeIndex = Math.min(lastRow + col, total - 1);
                }
            } else if (dir === 'left') {
                if (b.episodeIndex % cols === 0) { b.seriesPanel = 'seasons'; APP.renderSeasons(); }
                else b.episodeIndex--;
            } else if (dir === 'right') {
                if (b.episodeIndex % cols !== cols - 1 && b.episodeIndex + 1 < total) b.episodeIndex++;
            }
            APP.renderEpisodes(APP.getSeasonNumber(b.seasons[b.seasonIndex], b.seasonIndex));
        }
    },

    activateSeries: function () {
        var b = APP.state.browse;
        if (b.seriesPanel === 'seriesSearch') { APP.exitSeriesSearch(); return; }
        if (b.seriesPanel === 'seasons') {
            if (b.filteredEpisodes && b.filteredEpisodes.length > 0) {
                b.seriesPanel = 'episodes'; b.episodeIndex = 0; APP.renderSeasons();
                APP.renderEpisodes(APP.getSeasonNumber(b.seasons[b.seasonIndex], b.seasonIndex));
            }
        } else {
            var ep = b.filteredEpisodes[b.episodeIndex];
            if (!ep) return;
            var seasonNum = APP.getSeasonNumber(b.seasons[b.seasonIndex], b.seasonIndex);
            var epNum = ep.episode_num || (b.episodeIndex + 1);
            var label = 'T' + seasonNum + 'E' + epNum + ' - ' + (ep.title || 'Episodio');
            APP.playEpisode(ep.id, ep.container_extension || 'mp4', label);
        }
    },

    buildStreamUrl: function (id, ext) {
        var c = APP.state.credentials;
        if (!c) return null;
        if (APP.state.section === 'live') return c.server + '/live/' + c.username + '/' + c.password + '/' + id + '.ts';
        if (APP.state.section === 'vod') return c.server + '/movie/' + c.username + '/' + c.password + '/' + id + '.' + (ext || 'mp4');
        return null;
    },

    playItem: function (id, name, ext) {
        var url = APP.buildStreamUrl(id, ext);
        if (!url) { alert('URL invalida.'); return; }
        APP.state.previousScreen = 'browse';
        APP.state.currentStream = { id: id, name: name, ext: ext, url: url };
        document.getElementById('player-title').innerHTML = name;
        APP.showScreen('player');
        document.getElementById('pluginPlayer').style.visibility = 'visible';
        setTimeout(function () { APP.playerOpen(url); }, 200);
    },

    playEpisode: function (epId, ext, name) {
        var c = APP.state.credentials;
        if (!c) return;
        var url = c.server + '/series/' + c.username + '/' + c.password + '/' + epId + '.' + (ext || 'mp4');
        APP.state.previousScreen = 'series';
        APP.state.currentStream = { id: epId, name: name, ext: ext, url: url };
        document.getElementById('player-title').innerHTML = name;
        APP.showScreen('player');
        document.getElementById('pluginPlayer').style.visibility = 'visible';
        setTimeout(function () { APP.playerOpen(url); }, 200);
    },

    playerOpen: function (url) {
        var p = document.getElementById('pluginPlayer');
        var ok = false;
        try {
            if (p && typeof p.Execute === 'function') {
                p.Execute('Stop'); p.Execute('Open', url); p.Execute('Play');
                APP.state.playerState = 'playing'; ok = true;
            }
        } catch (e) {}
        if (!ok) try {
            if (p && typeof p.Open === 'function') {
                if (typeof p.Stop === 'function') p.Stop();
                p.Open(url); if (typeof p.Play === 'function') p.Play();
                APP.state.playerState = 'playing'; ok = true;
            }
        } catch (e) {}
        if (!ok) try {
            if (typeof webapis !== 'undefined' && webapis.avplay) {
                webapis.avplay.open(url);
                webapis.avplay.setDisplayRect(0, 0, 1280, 720);
                webapis.avplay.prepareAsync(function () {
                    webapis.avplay.play(); APP.state.playerState = 'playing';
                }, function () {});
                ok = true;
            }
        } catch (e) {}
        if (!ok) alert('Player nativo nao disponivel. Teste na TV.');
    },

    playerTogglePause: function () {
        var p = document.getElementById('pluginPlayer');
        if (APP.state.playerState === 'playing') {
            try {
                if (p && typeof p.Execute === 'function') p.Execute('Pause');
                else if (p && typeof p.Pause === 'function') p.Pause();
                else if (typeof webapis !== 'undefined' && webapis.avplay) webapis.avplay.pause();
                APP.state.playerState = 'paused';
            } catch (e) {}
        } else if (APP.state.playerState === 'paused') {
            try {
                if (p && typeof p.Execute === 'function') p.Execute('Resume');
                else if (p && typeof p.Resume === 'function') p.Resume();
                else if (p && typeof p.Play === 'function') p.Play();
                else if (typeof webapis !== 'undefined' && webapis.avplay) webapis.avplay.play();
                APP.state.playerState = 'playing';
            } catch (e) {}
        }
    },

    playerClose: function () {
        var p = document.getElementById('pluginPlayer');
        try {
            if (p && typeof p.Execute === 'function') p.Execute('Stop');
            else if (p && typeof p.Stop === 'function') p.Stop();
            else if (typeof webapis !== 'undefined' && webapis.avplay) webapis.avplay.stop();
        } catch (e) {}
        APP.state.playerState = 'stopped'; APP.state.currentStream = null;
        if (p) p.style.visibility = 'hidden';
        if (APP.state.previousScreen === 'series') {
            APP.showScreen('series');
            APP.renderSeasons();
            APP.renderEpisodes(APP.getSeasonNumber(APP.state.browse.seasons[APP.state.browse.seasonIndex], APP.state.browse.seasonIndex));
        } else {
            APP.showScreen('browse'); APP.renderCategories(); APP.renderContents();
        }
    },

    goBack: function () {
        if (APP.state.screen === 'player') APP.playerClose();
        else if (APP.state.screen === 'series') { APP.showScreen('browse'); APP.renderCategories(); APP.renderContents(); }
        else if (APP.state.screen === 'browse') APP.showScreen('dashboard');
    },

    trim: function (s) { return (s || '').replace(/^\s+|\s+$/g, ''); },
    escape: function (s) {
        if (!s) return '';
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },

    handleKey: function (e) {
        var code = e.keyCode;
        if (APP.state.screen === 'login') { if (code === 13) { APP.doLogin(); e.preventDefault(); } return; }
        if (APP.state.screen === 'browse' && APP.state.browse.activePanel === 'search') {
            if (code === 40) { APP.exitSearch(); e.preventDefault(); }
            else if (code === 13 || code === 27 || code === 461) { APP.exitSearch(); e.preventDefault(); }
            return;
        }
        if (APP.state.screen === 'series' && APP.state.browse.seriesPanel === 'seriesSearch') {
            if (code === 40) { APP.exitSeriesSearch(); e.preventDefault(); }
            else if (code === 13 || code === 27 || code === 461) { APP.exitSeriesSearch(); e.preventDefault(); }
            return;
        }
        if (APP.state.screen === 'player') {
            if (code === 13) { APP.playerTogglePause(); e.preventDefault(); }
            else if (code === 461 || code === 8 || code === 27) { APP.playerClose(); e.preventDefault(); }
            return;
        }
        if (APP.state.screen === 'series') {
            if (code === 37) { APP.navigateSeries('left'); e.preventDefault(); }
            else if (code === 38) { APP.navigateSeries('up'); e.preventDefault(); }
            else if (code === 39) { APP.navigateSeries('right'); e.preventDefault(); }
            else if (code === 40) { APP.navigateSeries('down'); e.preventDefault(); }
            else if (code === 13) { APP.activateSeries(); e.preventDefault(); }
            else if (code === 461 || code === 8 || code === 27) { APP.goBack(); e.preventDefault(); }
            return;
        }
        if (APP.state.screen === 'browse') {
            if (code === 37) { APP.navigateBrowse('left'); e.preventDefault(); }
            else if (code === 38) { APP.navigateBrowse('up'); e.preventDefault(); }
            else if (code === 39) { APP.navigateBrowse('right'); e.preventDefault(); }
            else if (code === 40) { APP.navigateBrowse('down'); e.preventDefault(); }
            else if (code === 13) { APP.activateBrowse(); e.preventDefault(); }
            else if (code === 461 || code === 8 || code === 27) { APP.goBack(); e.preventDefault(); }
            return;
        }
        if (code === 37) { APP.moveFocus('left'); e.preventDefault(); }
        else if (code === 38) { APP.moveFocus('up'); e.preventDefault(); }
        else if (code === 39) { APP.moveFocus('right'); e.preventDefault(); }
        else if (code === 40) { APP.moveFocus('down'); e.preventDefault(); }
        else if (code === 13) { APP.activateFocused(); e.preventDefault(); }
        else if (code === 461 || code === 8 || code === 27) { APP.goBack(); e.preventDefault(); }
    }
};

window.onload = function () {
    document.onkeydown = APP.handleKey;
    var btn = document.getElementById('btn-login');
    if (btn) btn.onclick = function () { APP.doLogin(); };
    var si = document.getElementById('search-input');
    if (si) si.oninput = APP.onSearchInput;
    var ssi = document.getElementById('series-search-input');
    if (ssi) ssi.oninput = APP.onSeriesSearchInput;
    APP.resetFocus();
};
