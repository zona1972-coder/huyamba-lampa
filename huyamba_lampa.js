(function () {
    'use strict';

    if (window.huyamba_lampa_plugin) return;
    window.huyamba_lampa_plugin = true;

    var BASE = 'https://ru.huyamba.name';
    var VERSION = '1.1.4';

    function proxyUrl(url) {
        url = String(url || '');
        if (/^https:\/\/proxy\.cors\.dev\//i.test(url)) return url;
        return 'https://proxy.cors.dev/' + url;
    }

    function notify(text) {
        if (window.Lampa && Lampa.Noty) Lampa.Noty.show(text);
        else if (window.console) console.log('[Huyamba] ' + text);
    }

    function decode(text) {
        var box = document.createElement('textarea');
        box.innerHTML = text || '';
        return box.value;
    }

    function absolute(url) {
        if (!url) return '';
        url = decode(url).replace(/\\\//g, '/').replace(/&amp;/g, '&');
        if (/^(data:|javascript:)/i.test(url)) return '';
        if (url.indexOf('//') === 0) return 'https:' + url;
        if (/^https?:\/\//i.test(url)) return url;
        return BASE + (url.charAt(0) === '/' ? '' : '/') + url;
    }

    function clean(text) {
        return decode(String(text || '').replace(/<script[\s\S]*?<\/script>/gi, '')
            .replace(/<style[\s\S]*?<\/style>/gi, '')
            .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).trim();
    }

    function extractItems(html, mode) {
        var doc = document.createElement('div');
        doc.innerHTML = html;
        var found = [];
        var seen = {};
        var links = doc.querySelectorAll('a[href]');
        var pattern = mode === 'categories' ? /\/(category|categories|genre)\//i :
            mode === 'models' ? /\/(model|models|actor|actors)\//i :
            mode === 'photos' ? /\/(photo|photos|album|albums)\//i : /\/video\//i;

        for (var i = 0; i < links.length; i++) {
            var a = links[i];
            var href = absolute(a.getAttribute('href'));
            if (!href || !pattern.test(href) || seen[href]) continue;
            if (href === BASE + '/videos/' || href === BASE + '/categories/') continue;

            var title = clean(a.getAttribute('title') || a.textContent || a.innerText);
            var img = a.querySelector('img');
            var image = '';
            if (img) image = absolute(img.getAttribute('data-src') || img.getAttribute('data-original') ||
                img.getAttribute('src') || img.getAttribute('data-lazy-src'));
            if (!title && img) title = img.getAttribute('alt') || '';
            if (!title) continue;
            seen[href] = true;
            found.push({ title: title, url: href, image: image });
        }
        return found;
    }

    function extractCategories(html) {
        var doc = document.createElement('div');
        doc.innerHTML = html;
        var links = doc.querySelectorAll('a[href]');
        var out = [], seen = {};
        for (var i = 0; i < links.length; i++) {
            var a = links[i], href = absolute(a.getAttribute('href'));
            if (!href || !/\/(category|categories|genre)\//i.test(href) || seen[href]) continue;
            var title = clean(a.textContent || a.innerText);
            if (!title || title.length > 100) continue;
            seen[href] = true;
            out.push({ title: title, url: href });
        }
        return out;
    }

    function extractMedia(html) {
        // Huyamba stream format observed in BWA:
        // https://mamba.huyamba.icu/get_file/.../9056hd.mp4/?v-acctoken=...
        var patterns = [
            /<source[^>]+src\s*=\s*["']([^"']+\.(?:m3u8|mp4|mpd)\/?(?:\?[^"']*)?)["']/ig,
            /<video[^>]+src\s*=\s*["']([^"']+\.(?:m3u8|mp4|mpd)\/?(?:\?[^"']*)?)["']/ig,
            /["'](?:file|src|url|hls|mp4|playlist)["']\s*:\s*["']([^"']+\.(?:m3u8|mp4|mpd)\/?(?:\?[^"']*)?)["']/ig,
            /(https?:\\?\/\\?\/[^"'\\\s<>]+?\.(?:m3u8|mp4|mpd)\/?(?:\?[^"'\\\s<>]*)?)/ig,
            /(https?:\\?\/\\?\/[^"'\\\s<>]*mamba\.huyamba\.icu\/get_file\/[^"'\\\s<>]+?\.mp4\/?(?:\?[^"'\\\s<>]*)?)/ig
        ];
        for (var p = 0; p < patterns.length; p++) {
            patterns[p].lastIndex = 0;
            var match = patterns[p].exec(html);
            if (match && match[1]) return absolute(match[1]);
        }
        return '';
    }

    function extractFrame(html) {
        var m = /<iframe[^>]+src\s*=\s*["']([^"']+)["']/i.exec(html);
        return m ? absolute(m[1]) : '';
    }

    function request(url, success, error) {
        var net = new Lampa.Reguest();
        net.timeout(20000);
        net.silent(proxyUrl(url), function (html) {
            success(String(html || ''), net);
        }, function (e) {
            if (error) error(e, net);
        }, null, { dataType: 'text' });
        return net;
    }

    function HuyambaScreen(object) {
        var self = this;
        var net = new Lampa.Reguest();
        net.timeout(25000);
        var scroll = new Lampa.Scroll({ mask: true, over: true });
        var html = $('<div class="huyamba-screen"></div>');
        html.append(scroll.render(true));
        var alive = true;
        var page = object.page || 1;
        var currentUrl = object.target || (BASE + '/videos/');
        var mode = object.mode || 'videos';
        var title = object.title || 'ХУЯМБА';
        var search = object.search || '';
        var lastFocused = false;

        function refreshFocus(preferred) {
            var root = html;
            Lampa.Controller.collectionSet(root);
            var target = preferred || lastFocused || false;
            Lampa.Controller.collectionFocus(target, root);
            if (target) scroll.update(target, true);
        }

        function status(text) {
            if (self.activity && self.activity.loader) self.activity.loader(false);
            if (self.activity && self.activity.empty) self.activity.empty(text || 'Ничего не найдено');
        }

        function openScreen(url, name, kind) {
            Lampa.Activity.push({
                url: url, title: name, component: 'huyamba_lampa',
                target: url, mode: kind || 'videos', page: 1
            });
        }

        function itemElement(item, kind) {
            var el = $('<div class="card selector" style="width:12.5em;margin:0 1em 1.5em 0;vertical-align:top;display:inline-block;">' +
                '<div class="card__view" style="height:7.2em;background:#222;border-radius:.3em;overflow:hidden;">' +
                (item.image ? '<img src="' + proxyUrl(item.image).replace(/"/g, '&quot;') + '" referrerpolicy="no-referrer" style="width:100%;height:100%;object-fit:cover;">' : '') +
                '</div><div class="card__title" style="white-space:normal;max-height:3em;overflow:hidden;">' +
                $('<div>').text(item.title).html() + '</div></div>');
            el.on('hover:focus', function () { lastFocused = el; scroll.update(el, true); });
            el.on('hover:enter click', function () {
                if (kind === 'categories' || kind === 'models' || kind === 'photos') {
                    openScreen(item.url, item.title, kind === 'categories' ? 'videos' : kind);
                } else {
                    openDetail(item);
                }
            });
            return el;
        }

        function openDetail(item) {
            Lampa.Activity.push({
                url: item.url, title: item.title, component: 'huyamba_detail',
                item: item, page: 1
            });
        }

        function renderMenu() {
            var menu = $('<div class="category-full"><div class="category-full__title">Разделы ХУЯМБА</div></div>');
            var actions = [
                ['Новое видео', BASE + '/videos/', 'videos'],
                ['Категории', BASE + '/categories/', 'categories'],
                ['Фотоальбомы', BASE + '/albums/', 'photos'],
                ['Модели', BASE + '/models/', 'models']
            ];
            actions.forEach(function (a) {
                var b = $('<div class="selector full-start__button" style="display:inline-block;margin:.5em;padding:.8em 1.2em;">' + a[0] + '</div>');
                b.on('hover:focus', function () { lastFocused = b; scroll.update(b); });
                b.on('hover:enter click', function () { openScreen(a[1], a[0], a[2]); });
                menu.append(b);
            });

            var searchBox = $('<div style="margin:1em 0;max-width:38em;"><input class="input" type="text" placeholder="Поиск по сайту" style="width:100%;padding:.8em;box-sizing:border-box;"></div>');
            var input = searchBox.find('input');
            input.val(search);
            var searchButton = $('<div class="selector full-start__button" style="display:inline-block;margin:.5em;padding:.8em 1.2em;">Найти</div>');
            searchButton.on('hover:focus', function () { lastFocused = searchButton; scroll.update(searchButton); });
            searchButton.on('hover:enter click', function () {
                var q = input.val();
                if (q) {
                    var searchUrl = BASE + '/?s=' + encodeURIComponent(q);
                    openScreen(searchUrl, 'Поиск: ' + q, 'videos');
                }
            });
            menu.append(searchBox).append(searchButton);
            scroll.append(menu);
        }

        function load() {
            self.activity.loader(true);
            net.silent(proxyUrl(currentUrl), function (html) {
                if (!alive) return;
                self.activity.loader(false);
                html = typeof html === 'string' ? html : String(html || '');
                var probe = document.createElement('div');
                probe.innerHTML = html;
                var linksCount = probe.querySelectorAll('a[href]').length;
                var items = extractItems(html, mode);
                if (mode === 'categories') items = extractCategories(html);
                var diag = $('<div class="card" style="padding:1em;margin:1em;white-space:normal;"></div>');
                diag.text('Диагностика ХУЯМБА: ответ сайта получен. Размер страницы: ' + html.length +
                    ' символов. Ссылок: ' + linksCount + '. Карточек распознано: ' + items.length +
                    '. Раздел: ' + mode + '. Адрес: ' + currentUrl);
                scroll.append(diag);
                if (!items.length) {
                    var empty = $('<div class="card" style="padding:2em;">Карточки не найдены. Пришлите фото строки «Диагностика ХУЯМБА».</div>');
                    scroll.append(empty);
                } else {
                    var grid = $('<div class="items-cards" style="padding:1em;display:flex;flex-wrap:wrap;align-items:flex-start;"></div>');
                    var firstCard = false;
                    items.forEach(function (item) {
                        var card = itemElement(item, mode);
                        if (!firstCard) firstCard = card;
                        grid.append(card);
                    });
                    scroll.append(grid);
                }
                var next = $('<div class="selector full-start__button" style="margin:1em;padding:1em;">Следующая страница →</div>');
                next.on('hover:focus', function () { lastFocused = next; scroll.update(next); });
                next.on('hover:enter click', function () {
                    var nextUrl = currentUrl.replace(/\/page\/\d+\/?$/, '').replace(/\/$/, '') + '/page/' + (page + 1) + '/';
                    openScreen(nextUrl, title + ' — ' + (page + 1), mode);
                });
                scroll.append(next);
                if (items.length) {
                    if (self.activity && self.activity.toggle) self.activity.toggle();
                    refreshFocus(firstCard);
                    setTimeout(function () {
                        if (alive) refreshFocus(firstCard);
                    }, 300);
                } else refreshFocus();
            }, function (err) {
                if (!alive) return;
                self.activity.loader(false);
                var statusCode = err && typeof err.status !== 'undefined' ? err.status : 'нет';
                var statusText = err && (err.statusText || err.message) ? (err.statusText || err.message) : 'не указано';
                var responseText = err && err.responseText ? String(err.responseText).replace(/\\s+/g, ' ').slice(0, 700) : '';
                var responseUrl = err && err.responseURL ? err.responseURL : currentUrl;
                var readyState = err && typeof err.readyState !== 'undefined' ? err.readyState : 'нет';
                var message = 'ДИАГНОСТИКА ХУЯМБА v' + VERSION +
                    '\\nHTTP status: ' + statusCode +
                    '\\nstatusText: ' + statusText +
                    '\\nreadyState: ' + readyState +
                    '\\nURL: ' + responseUrl +
                    (statusCode === 0 || statusCode === 'нет' ? '\\nВозможны CORS, DNS, TLS или блокировка запроса приложением.' : '') +
                    (responseText ? '\\nОтвет сервера: ' + responseText : '\\nТело ответа: отсутствует');
                var diag = $('<div class="card" style="padding:2em;white-space:pre-wrap;overflow-wrap:anywhere;"></div>').text(message);
                scroll.append(diag);
                refreshFocus();
            }, null, { dataType: 'text' });
        }

        this.create = function () {
            renderMenu();
            load();
            return this.render();
        };
        this.start = function () {
            Lampa.Controller.add('content', {
                toggle: function () {
                    Lampa.Controller.collectionSet(html);
                    Lampa.Controller.collectionFocus(lastFocused || false, html);
                },
                left: function () {
                    if (window.Navigator && Navigator.canmove('left')) Navigator.move('left');
                    else Lampa.Controller.toggle('menu');
                },
                right: function () {
                    if (window.Navigator && Navigator.canmove('right')) Navigator.move('right');
                },
                up: function () {
                    if (window.Navigator && Navigator.canmove('up')) Navigator.move('up');
                },
                down: function () {
                    if (window.Navigator && Navigator.canmove('down')) Navigator.move('down');
                },
                back: function () { Lampa.Activity.backward(); }
            });
            Lampa.Controller.toggle('content');
            refreshFocus();
        };
        this.stop = function () {};
        this.render = function () { return html; };
        this.destroy = function () {
            alive = false;
            net.clear();
            scroll.destroy();
            html.remove();
        };
    }

    function HuyambaDetail(object) {
        var self = this;
        var item = object.item || {};
        var net = new Lampa.Reguest();
        var scroll = new Lampa.Scroll({ mask: true, over: true });
        var html = $('<div class="huyamba-detail"></div>');
        html.append(scroll.render(true));
        var playButton = false;
        var alive = true;

        function playFrom(html, depth) {
            var media = extractMedia(html);
            if (media) {
                if (Lampa.Player && Lampa.Player.play) {
                    Lampa.Player.play({
                        url: media,
                        title: item.title || 'ХУЯМБА',
                        quality: 'auto',
                        headers: { 'Referer': BASE + '/' }
                    });
                } else notify('В этой версии Lampa недоступен встроенный плеер.');
                return;
            }
            var frame = depth < 2 ? extractFrame(html) : '';
            if (frame) {
                net.silent(proxyUrl(frame), function (frameHtml) {
                    if (alive) playFrom(frameHtml, depth + 1);
                }, function () {
                    notify('Не удалось получить прямую ссылку на видео.');
                }, null, { dataType: 'text' });
            } else {
                notify('Сайт не предоставил прямую ссылку MP4/HLS/DASH. Встроенный плеер не может запустить embed-страницу.');
            }
        }

        this.create = function () {
            self.activity.loader(true);
            net.silent(proxyUrl(item.url), function (html) {
                if (!alive) return;
                self.activity.loader(false);
                var doc = document.createElement('div');
                doc.innerHTML = html;
                var heading = $('<div class="full-start"><div class="full-start__title">' +
                    $('<div>').text(item.title || 'Видео').html() +
                    '</div><div class="full-start__details">Источник: ru.huyamba.name</div></div>');
                var play = $('<div class="selector full-start__button" style="margin:1em 0;padding:1em 1.5em;">▶ Смотреть во встроенном плеере Lampa</div>');
                play.on('hover:focus', function () { Lampa.Controller.collectionSet(scroll.render()); });
                play.on('hover:enter click', function () { playFrom(html, 0); });
                var descText = '';
                var desc = doc.querySelector('meta[name="description"]');
                if (desc) descText = desc.getAttribute('content') || '';
                var description = $('<div style="padding:1em;white-space:normal;">' +
                    $('<div>').text(descText).html() + '</div>');
                scroll.append(heading);
                scroll.append(play);
                scroll.append(description);
                var back = $('<div class="selector full-start__button" style="margin:1em;padding:1em;">Открыть страницу сайта</div>');
                back.on('hover:enter click', function () {
                    if (Lampa.Platform && Lampa.Platform.openUrl) { Lampa.Platform.openUrl(item.url); return; }
                    window.open(item.url, '_blank');
                });
                scroll.append(back);
                playButton = play;
                if (self.activity && self.activity.toggle) self.activity.toggle();
                Lampa.Controller.collectionSet(html);
                Lampa.Controller.collectionFocus(playButton, html);
            }, function () {
                if (!alive) return;
                self.activity.loader(false);
                notify('Ошибка загрузки страницы видео.');
            }, null, { dataType: 'text' });
            return this.render();
        };
        this.start = function () {
            Lampa.Controller.add('content', {
                toggle: function () {
                    Lampa.Controller.collectionSet(html);
                    Lampa.Controller.collectionFocus(playButton || false, html);
                },
                left: function () {
                    if (window.Navigator && Navigator.canmove('left')) Navigator.move('left');
                    else Lampa.Controller.toggle('menu');
                },
                right: function () { if (window.Navigator) Navigator.move('right'); },
                up: function () { if (window.Navigator) Navigator.move('up'); },
                down: function () { if (window.Navigator) Navigator.move('down'); },
                back: function () { Lampa.Activity.backward(); }
            });
            Lampa.Controller.toggle('content');
        };
        this.stop = function () {};
        this.render = function () { return html; };
        this.destroy = function () { alive = false; net.clear(); scroll.destroy(); html.remove(); };
    }

    function init() {
        if (!window.Lampa || !Lampa.Component || !Lampa.Activity) return;
        if (!Lampa.Component.get('huyamba_lampa')) {
            Lampa.Component.add('huyamba_lampa', HuyambaScreen);
            Lampa.Component.add('huyamba_detail', HuyambaDetail);
        }
        var btn = $('<li class="menu__item selector"><div class="menu__ico"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M4 4h16v16H4z"/></svg></div><div class="menu__text">ХУЯМБА</div></li>');
        btn.on('hover:enter click', function () {
            Lampa.Activity.push({
                url: '', title: 'ХУЯМБА', component: 'huyamba_lampa',
                target: BASE + '/videos/', mode: 'videos', page: 1
            });
        });
        var list = $('.menu .menu__list').eq(0);
        if (list.length && !list.find('.huyamba-menu-entry').length) {
            btn.addClass('huyamba-menu-entry');
            list.append(btn);
        }
        if (window.console) console.log('[Huyamba Lampa] loaded v' + VERSION);
    }

    if (window.appready) init();
    else if (window.Lampa && Lampa.Listener) {
        Lampa.Listener.follow('app', function (e) {
            if (e.type === 'ready') init();
        });
    } else {
        var tries = 0;
        var timer = setInterval(function () {
            tries++;
            if (window.appready) { clearInterval(timer); init(); }
            if (tries > 30) clearInterval(timer);
        }, 500);
    }
}());