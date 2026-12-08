/* Classic Pizza: слайдер, размеры, корзина, заказ, поиск, выезжающие панели. */
( function () {
	'use strict';

	var cfg = window.PIZZA || {};
	var CART_KEY = 'pc_cart_v1';
	var $ = function ( sel, root ) { return ( root || document ).querySelector( sel ); };
	var $$ = function ( sel, root ) { return Array.prototype.slice.call( ( root || document ).querySelectorAll( sel ) ); };
	var reduceMotion = window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;

	document.documentElement.classList.add( 'js' );

	function money( n ) {
		return Number( n ).toLocaleString( 'ru-RU' ) + ' ' + ( cfg.currency || 'сом' );
	}
	function esc( s ) {
		return String( s ).replace( /[&<>"']/g, function ( c ) {
			return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ c ];
		} );
	}

	/* ---------- Тост ---------- */
	var toastEl = $( '[data-toast]' ), toastTimer;
	function toast( text ) {
		if ( ! toastEl ) { return; }
		toastEl.textContent = text;
		toastEl.hidden = false;
		requestAnimationFrame( function () { toastEl.classList.add( 'is-shown' ); } );
		clearTimeout( toastTimer );
		toastTimer = setTimeout( function () {
			toastEl.classList.remove( 'is-shown' );
			setTimeout( function () { toastEl.hidden = true; }, 300 );
		}, 2200 );
	}

	/* ---------- Панели: меню, поиск, корзина ---------- */
	var lastFocus = null;
	function openPanel( id ) {
		var el = document.getElementById( id );
		if ( ! el ) { return; }
		lastFocus = document.activeElement;
		el.hidden = false;
		document.body.classList.add( 'is-locked' );
		$$( '[data-open="' + id + '"]' ).forEach( function ( b ) { b.setAttribute( 'aria-expanded', 'true' ); } );
		requestAnimationFrame( function () {
			el.classList.add( 'is-open' );
			var focusable = $( 'input:not([type=hidden]):not([tabindex="-1"]), button, a[href]', el.lastElementChild );
			if ( 'search' === id ) { focusable = $( '[data-search-input]', el ); }
			if ( 'account' === id ) { focusable = $( '[data-account-form]:not([hidden]) input', el ); }
			if ( focusable ) { focusable.focus( { preventScroll: true } ); }
		} );
		if ( 'cart' === id ) { renderCart(); }
	}
	function closePanel( el ) {
		if ( ! el || el.hidden ) { return; }
		el.classList.remove( 'is-open' );
		$$( '[data-open="' + el.id + '"]' ).forEach( function ( b ) { b.setAttribute( 'aria-expanded', 'false' ); } );
		setTimeout( function () {
			el.hidden = true;
			if ( ! $( '.drawer.is-open, .search.is-open, .cart.is-open, .account.is-open' ) ) { document.body.classList.remove( 'is-locked' ); }
		}, 320 );
		if ( lastFocus && lastFocus.focus ) { lastFocus.focus( { preventScroll: true } ); }
	}
	document.addEventListener( 'click', function ( e ) {
		var opener = e.target.closest( '[data-open]' );
		if ( opener ) { e.preventDefault(); openPanel( opener.getAttribute( 'data-open' ) ); return; }
		var closer = e.target.closest( '[data-close]' );
		if ( closer ) { closePanel( closer.closest( '.drawer, .search, .cart, .account' ) ); }
	} );
	document.addEventListener( 'keydown', function ( e ) {
		if ( 'Escape' === e.key ) { closePanel( $( '.drawer.is-open, .search.is-open, .cart.is-open, .account.is-open' ) ); }
	} );

	/* ---------- Вход и регистрация (демо: данные никуда не отправляются и не сохраняются) ---------- */
	var account = $( '#account' );
	if ( account ) {
		var accMsg = $( '[data-account-message]', account );
		var adminLink = $( '[data-account-admin]', account );
		if ( cfg.demo && adminLink ) { adminLink.hidden = true; }
		$$( '[data-account-tab]', account ).forEach( function ( tab ) {
			tab.addEventListener( 'click', function () {
				var name = tab.getAttribute( 'data-account-tab' );
				$$( '[data-account-tab]', account ).forEach( function ( t ) {
					var on = t === tab;
					t.classList.toggle( 'is-active', on );
					t.setAttribute( 'aria-selected', on ? 'true' : 'false' );
				} );
				$$( '[data-account-form]', account ).forEach( function ( f ) { f.hidden = f.getAttribute( 'data-account-form' ) !== name; } );
				accMsg.textContent = '';
				accMsg.classList.remove( 'is-ok' );
				var first = $( '[data-account-form="' + name + '"] input', account );
				if ( first ) { first.focus( { preventScroll: true } ); }
			} );
		} );
		$$( '[data-account-form]', account ).forEach( function ( form ) {
			form.addEventListener( 'submit', function ( e ) {
				e.preventDefault();
				var bad = null;
				$$( 'input', form ).forEach( function ( inp ) {
					var v = inp.value.trim(), ok = v.length > 0;
					if ( ok && 'tel' === inp.type ) { ok = v.replace( /\D/g, '' ).length >= 9; }
					if ( ok && inp.minLength > 0 ) { ok = v.length >= inp.minLength; }
					inp.closest( '.order__field' ).classList.toggle( 'has-error', ! ok );
					if ( ! ok && ! bad ) { bad = inp; }
				} );
				accMsg.classList.remove( 'is-ok' );
				if ( bad ) {
					accMsg.textContent = 'password' === bad.name ? 'Пароль — не меньше 6 символов.' : ( 'tel' === bad.type ? 'Введите номер телефона полностью.' : 'Заполните все поля.' );
					bad.focus();
					return;
				}
				$$( 'input[type=password]', form ).forEach( function ( inp ) { inp.value = ''; } );
				accMsg.classList.add( 'is-ok' );
				accMsg.textContent = 'Это демо-версия сайта: личный кабинет появится на рабочем сайте. Данные никуда не отправлены.';
			} );
		} );
	}

	/* ---------- Слайдер первого экрана ---------- */
	var slider = $( '[data-slider]' );
	if ( slider ) {
		var slides = $$( '[data-slide]', slider ), dots = $$( '[data-dot]', slider );
		var current = parseInt( slider.getAttribute( 'data-active' ), 10 ) || 0, timer;
		var show = function ( i ) {
			var prev = slides[ current ];
			current = ( i + slides.length ) % slides.length;
			if ( prev && prev !== slides[ current ] ) {
				prev.classList.add( 'is-leaving' ); // пока уходящий слайд гаснет, его анимации не сбрасываем
				setTimeout( function () { prev.classList.toggle( 'is-leaving', false ); }, 1050 );
			}
			slides.forEach( function ( s, n ) {
				s.classList.toggle( 'is-active', n === current );
				s.setAttribute( 'aria-hidden', n === current ? 'false' : 'true' );
				s.inert = n !== current;
			} );
			dots.forEach( function ( d, n ) {
				d.classList.toggle( 'is-active', n === current );
				d.setAttribute( 'aria-selected', n === current ? 'true' : 'false' );
			} );
		};
		var play = function () {
			clearInterval( timer );
			if ( ! reduceMotion && slides.length > 1 ) { timer = setInterval( function () { show( current + 1 ); }, 7000 ); }
		};
		dots.forEach( function ( d ) {
			d.addEventListener( 'click', function () { show( parseInt( d.getAttribute( 'data-dot' ), 10 ) ); play(); } );
		} );
		// Пауза, только пока курсор на тексте/кнопке или точках (по всему экрану работает параллакс).
		$$( '.hero__content, .hero__dots', slider ).forEach( function ( el ) {
			el.addEventListener( 'mouseenter', function () { clearInterval( timer ); } );
			el.addEventListener( 'mouseleave', play );
		} );
		play();
	}

	/* ---------- Карусель «Популярные пиццы»: стоит, пока пиццу держат нажатой ---------- */
	$$( '.popular__viewport' ).forEach( function ( v ) {
		var hold = function () { v.classList.add( 'is-held' ); };
		var free = function () { v.classList.remove( 'is-held' ); };
		v.addEventListener( 'pointerdown', hold );
		[ 'pointerup', 'pointercancel', 'pointerleave' ].forEach( function ( ev ) { v.addEventListener( ev, free ); } );
	} );

	/* ---------- Размер пиццы ---------- */
	document.addEventListener( 'click', function ( e ) {
		var btn = e.target.closest( '[data-size]' );
		if ( ! btn ) { return; }
		var card = btn.closest( '[data-item]' );
		var item = JSON.parse( card.getAttribute( 'data-item' ) );
		var idx = parseInt( btn.getAttribute( 'data-size' ), 10 );
		card.setAttribute( 'data-selected', idx );
		btn.parentNode.classList.remove( 'is-ask' );
		$$( '[data-size]', card ).forEach( function ( b ) {
			var on = b === btn;
			b.classList.toggle( 'is-active', on );
			b.setAttribute( 'aria-checked', on ? 'true' : 'false' );
		} );
		var price = $( '[data-price]', card );
		if ( price && item.sizes[ idx ] ) {
			price.innerHTML = '<b>' + esc( Number( item.sizes[ idx ].price ).toLocaleString( 'ru-RU' ) ) + '</b> ' + esc( cfg.currency || 'сом' );
		}
	} );

	/* ---------- Корзина (хранится в браузере) ---------- */
	function loadCart() {
		try { return JSON.parse( localStorage.getItem( CART_KEY ) ) || []; } catch ( err ) { return []; }
	}
	function saveCart( cart ) {
		try { localStorage.setItem( CART_KEY, JSON.stringify( cart ) ); } catch ( err ) { /* приватный режим */ }
		updateCount( cart );
	}
	function updateCount( cart ) {
		var n = cart.reduce( function ( s, it ) { return s + it.qty; }, 0 );
		$$( '[data-cart-count]' ).forEach( function ( el ) { el.textContent = n; } );
	}
	function cartTotal( cart ) {
		return cart.reduce( function ( s, it ) { return s + it.price * it.qty; }, 0 );
	}

	document.addEventListener( 'click', function ( e ) {
		var add = e.target.closest( '[data-add]' );
		if ( ! add ) { return; }
		var card = add.closest( '[data-item]' );
		var item = JSON.parse( card.getAttribute( 'data-item' ) );
		var idx = parseInt( card.getAttribute( 'data-selected' ), 10 );
		var size = item.sizes[ idx ];
		if ( ! size ) {
			var group = $( '.sizes', card );
			if ( group ) {
				group.classList.remove( 'is-ask' );
				void group.offsetWidth;
				group.classList.add( 'is-ask' );
				var first = $( '[data-size]', group );
				if ( first ) { first.focus( { preventScroll: true } ); }
			}
			toast( 'Сначала выберите размер: ' + item.sizes.map( function ( s ) { return s.label; } ).join( ', ' ) + ' см' );
			return;
		}
		var cart = loadCart();
		var line = cart.filter( function ( it ) { return it.id === item.id && it.size === idx; } )[ 0 ];
		if ( line ) {
			line.qty = Math.min( 20, line.qty + 1 );
			line.price = size.price;
		} else {
			cart.push( { id: item.id, size: idx, label: size.label, price: size.price, title: item.title, img: item.img, qty: 1 } );
		}
		saveCart( cart );
		var cartBtn = $( '.nav__cart' );
		if ( cartBtn ) {
			cartBtn.classList.remove( 'is-bump' );
			void cartBtn.offsetWidth;
			cartBtn.classList.add( 'is-bump' );
		}
		toast( item.title + ( size.label ? ', ' + size.label + ' см' : '' ) + ' — в корзине' );
	} );

	var list = $( '[data-cart-list]' ), form = $( '[data-order-form]' );
	function renderCart() {
		var cart = loadCart();
		var empty = ! cart.length;
		$( '[data-cart-view="items"]' ).hidden = false;
		$( '[data-cart-view="done"]' ).hidden = true;
		$( '[data-cart-empty]' ).hidden = ! empty;
		$( '[data-cart-total-row]' ).hidden = empty;
		form.hidden = empty;
		list.innerHTML = cart.map( function ( it, i ) {
			return '<li class="cart__item">' +
				( it.img ? '<img src="' + esc( it.img ) + '" alt="" width="64" height="64">' : '<span></span>' ) +
				'<div class="cart__item-name">' + esc( it.title ) + ( it.label ? '<small>' + esc( it.label ) + ' см</small>' : '' ) + '</div>' +
				'<span class="cart__item-sum">' + esc( money( it.price * it.qty ) ) + '</span>' +
				'<div class="cart__qty"><button type="button" data-qty="-1" data-i="' + i + '" aria-label="Меньше">−</button>' +
				'<span aria-label="Количество">' + it.qty + '</span>' +
				'<button type="button" data-qty="1" data-i="' + i + '" aria-label="Больше">+</button></div>' +
				'<button type="button" class="cart__remove" data-remove="' + i + '" aria-label="Убрать из корзины">×</button>' +
				'</li>';
		} ).join( '' );
		$( '[data-cart-total]' ).textContent = money( cartTotal( cart ) );
	}
	if ( list ) {
		list.addEventListener( 'click', function ( e ) {
			var cart = loadCart(), b;
			if ( ( b = e.target.closest( '[data-qty]' ) ) ) {
				var it = cart[ +b.getAttribute( 'data-i' ) ];
				if ( it ) { it.qty = Math.max( 1, Math.min( 20, it.qty + parseInt( b.getAttribute( 'data-qty' ), 10 ) ) ); }
			} else if ( ( b = e.target.closest( '[data-remove]' ) ) ) {
				cart.splice( +b.getAttribute( 'data-remove' ), 1 );
			} else {
				return;
			}
			saveCart( cart );
			renderCart();
		} );
	}

	/* ---------- Оформление заказа ---------- */
	function setError( name, text ) {
		var em = $( '[data-error="' + name + '"]', form );
		if ( em ) { em.textContent = text || ''; }
		var field = form.elements[ name ];
		if ( field && field.closest ) {
			var wrap = field.closest( '.order__field' );
			if ( wrap ) { wrap.classList.toggle( 'has-error', !! text ); }
			field.setAttribute( 'aria-invalid', text ? 'true' : 'false' );
		}
	}
	function validate() {
		var ok = true, f = form.elements;
		var checks = {
			name: f.name.value.trim().length >= 2 ? '' : 'Укажите имя',
			phone: /^\d{9,15}$/.test( f.phone.value.replace( /\D/g, '' ) ) ? '' : 'Проверьте номер телефона',
			address: f.address.value.trim().length >= 5 ? '' : 'Укажите адрес доставки',
			consent: f.consent.checked ? '' : 'Нужно согласие на обработку данных'
		};
		Object.keys( checks ).forEach( function ( k ) {
			setError( k, checks[ k ] );
			if ( checks[ k ] ) { ok = false; }
		} );
		return ok;
	}
	var orderKey = null, sending = false;
	if ( form ) {
		form.addEventListener( 'input', function ( e ) { if ( e.target.name ) { setError( e.target.name, '' ); } } );
		form.addEventListener( 'submit', function ( e ) {
			e.preventDefault();
			if ( sending ) { return; }
			var msg = $( '[data-order-message]', form );
			msg.textContent = '';
			var cart = loadCart();
			if ( ! cart.length ) { renderCart(); return; }
			if ( ! validate() ) {
				var bad = $( '[aria-invalid="true"]', form );
				if ( bad ) { bad.focus(); }
				return;
			}
			// Статичная демо-копия (GitHub Pages): сервера нет, заказ не отправляем.
			if ( cfg.demo ) {
				msg.textContent = 'Это демо-версия сайта: заказ не отправляется. На рабочем сайте он придёт в админку и на почту.';
				return;
			}
			orderKey = orderKey || ( window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString( 36 ).slice( 2 ) + Math.random().toString( 36 ).slice( 2 ) );
			var f = form.elements, submit = $( '.order__submit', form );
			sending = true;
			submit.disabled = true;
			submit.textContent = 'Отправляем…';
			fetch( cfg.api, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				credentials: 'same-origin',
				body: JSON.stringify( {
					nonce: cfg.nonce,
					token: cfg.token,
					key: orderKey,
					website: f.website.value,
					name: f.name.value,
					phone: f.phone.value,
					address: f.address.value,
					comment: f.comment.value,
					consent: f.consent.checked,
					items: cart.map( function ( it ) { return { id: it.id, size: it.size, qty: it.qty }; } )
				} )
			} )
				.then( function ( r ) { return r.json().catch( function () { return { ok: false }; } ); } )
				.then( function ( res ) {
					if ( res && res.ok ) {
						saveCart( [] );
						form.reset();
						orderKey = null;
						$( '[data-order-number]' ).textContent = '№' + res.order;
						$( '[data-cart-view="items"]' ).hidden = true;
						$( '[data-cart-view="done"]' ).hidden = false;
						return;
					}
					if ( res && res.errors ) {
						Object.keys( res.errors ).forEach( function ( k ) { setError( k, res.errors[ k ] ); } );
					}
					msg.textContent = ( res && res.message ) || 'Не удалось отправить заказ. Попробуйте ещё раз.';
				} )
				.catch( function () {
					msg.textContent = 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.';
				} )
				.then( function () {
					sending = false;
					submit.disabled = false;
					submit.textContent = 'Заказать';
				} );
		} );
	}

	/* ---------- Поиск по меню ---------- */
	var searchInput = $( '[data-search-input]' ), searchForm = $( '[data-search-form]' );
	if ( searchInput ) {
		var cards = $$( '[data-searchable] [data-item]' );
		var runSearch = function () {
			var q = searchInput.value.trim().toLowerCase(), found = 0;
			cards.forEach( function ( c ) {
				var hit = ! q || c.textContent.toLowerCase().indexOf( q ) !== -1;
				c.classList.toggle( 'is-hidden', ! hit );
				if ( hit ) { found++; }
			} );
			$( '[data-search-result]' ).textContent = q ? ( found ? 'Найдено: ' + found + '. Нажмите Enter, чтобы перейти к меню.' : 'Ничего не нашлось' ) : '';
		};
		searchInput.addEventListener( 'input', runSearch );
		searchForm.addEventListener( 'submit', function ( e ) {
			e.preventDefault();
			var first = $( '[data-searchable] [data-item]:not(.is-hidden)' );
			closePanel( $( '#search' ) );
			if ( first ) { setTimeout( function () { first.scrollIntoView( { behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' } ); }, 340 ); }
		} );
	}

	/* ---------- Лента популярных → карточка в меню ---------- */
	document.addEventListener( 'click', function ( e ) {
		var link = e.target.closest( '[data-goto]' );
		if ( ! link ) { return; }
		var target = document.getElementById( link.getAttribute( 'data-goto' ) );
		if ( ! target ) { return; }
		e.preventDefault();
		target.classList.remove( 'is-hidden' );
		target.scrollIntoView( { behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' } );
		target.classList.add( 'is-flash' );
		setTimeout( function () { target.classList.remove( 'is-flash' ); }, 1800 );
	} );

	/* ---------- Появление при прокрутке ---------- */
	var reveals = $$( '.reveal' );
	if ( 'IntersectionObserver' in window ) {
		var io = new IntersectionObserver( function ( entries ) {
			entries.forEach( function ( en ) {
				if ( en.isIntersecting ) { en.target.classList.add( 'is-visible' ); io.unobserve( en.target ); }
			} );
		}, { rootMargin: '0px 0px -8% 0px' } );
		reveals.forEach( function ( el ) { io.observe( el ); } );
	} else {
		reveals.forEach( function ( el ) { el.classList.add( 'is-visible' ); } );
	}

	/* ---------- Живой баннер: появление и параллакс за мышкой ---------- */
	var promo = $( '[data-parallax]' );
	if ( promo ) {
		if ( 'IntersectionObserver' in window ) {
			new IntersectionObserver( function ( entries, obs ) {
				entries.forEach( function ( en ) {
					if ( en.isIntersecting ) { promo.classList.add( 'is-visible' ); obs.disconnect(); }
				} );
			}, { threshold: .25 } ).observe( promo );
		} else {
			promo.classList.add( 'is-visible' );
		}
		if ( ! reduceMotion && window.matchMedia( '(hover: hover)' ).matches ) {
			var raf = 0;
			promo.addEventListener( 'mousemove', function ( e ) {
				if ( raf ) { return; }
				raf = requestAnimationFrame( function () {
					raf = 0;
					var r = promo.getBoundingClientRect();
					promo.style.setProperty( '--px', ( ( e.clientX - r.left ) / r.width * 2 - 1 ).toFixed( 3 ) );
					promo.style.setProperty( '--py', ( ( e.clientY - r.top ) / r.height * 2 - 1 ).toFixed( 3 ) );
				} );
			} );
			promo.addEventListener( 'mouseleave', function () {
				promo.style.setProperty( '--px', 0 );
				promo.style.setProperty( '--py', 0 );
			} );
		}
	}

	/* ---------- Первый экран: параллакс за мышкой и пауза, когда экран прокручен ---------- */
	var hero = $( '.hero' );
	if ( hero && ! reduceMotion ) {
		if ( window.matchMedia( '(hover: hover)' ).matches ) {
			var hraf = 0;
			hero.addEventListener( 'mousemove', function ( e ) {
				if ( hraf ) { return; }
				hraf = requestAnimationFrame( function () {
					hraf = 0;
					var r = hero.getBoundingClientRect();
					hero.style.setProperty( '--px', ( ( e.clientX - r.left ) / r.width * 2 - 1 ).toFixed( 3 ) );
					hero.style.setProperty( '--py', ( ( e.clientY - r.top ) / r.height * 2 - 1 ).toFixed( 3 ) );
				} );
			} );
			hero.addEventListener( 'mouseleave', function () {
				hero.style.setProperty( '--px', 0 );
				hero.style.setProperty( '--py', 0 );
			} );
		}
		if ( 'IntersectionObserver' in window ) {
			new IntersectionObserver( function ( entries ) {
				hero.classList.toggle( 'is-paused', ! entries[0].isIntersecting );
			} ).observe( hero );
		}
	}

	/* ---------- Шапка: фон появляется, когда страницу прокрутили ---------- */
	var nav = $( '.nav' );
	if ( nav ) {
		var onScroll = function () { nav.classList.toggle( 'is-stuck', window.scrollY > 20 ); };
		window.addEventListener( 'scroll', onScroll, { passive: true } );
		onScroll();
	}

	updateCount( loadCart() );
} )();
