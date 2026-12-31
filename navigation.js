(() => {
  const TOKEN_KEY = 'poupefruti_token';
  // Páginas restritas: ao desconectar, redirecionam para login.html.
  const RESTRICTED_PAGES = ['painel.html', 'pedidos.html', 'pedido.html', 'pagamento.html'];

  // Seção ativa da topbar do painel (âncoras internas da página).
  function setupSectionSpy(container) {
    if (!container) return;
    const links = Array.from(container.querySelectorAll('a[href^="#"]'));
    const targets = links.map(link => {
      const id = link.getAttribute('href').slice(1);
      return { link, id, section: document.getElementById(id) };
    }).filter(item => item.section);
    if (!targets.length) return;

    let scheduled = false;
    function update() {
      scheduled = false;
      const threshold = Math.min(window.innerHeight * 0.35, 200);
      let active = targets[0];
      for (const item of targets) {
        if (item.section.getBoundingClientRect().top <= threshold) active = item;
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
        active = targets[targets.length - 1];
      }
      for (const item of targets) {
        if (item === active) item.link.setAttribute('aria-current', 'location');
        else item.link.removeAttribute('aria-current');
      }
    }
    function requestUpdate() {
      if (scheduled) return;
      scheduled = true;
      window.requestAnimationFrame(update);
    }

    for (const link of links) {
      link.addEventListener('click', () => {
        requestUpdate();
        setTimeout(update, 0);
      });
    }
    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('resize', requestUpdate);
    window.addEventListener('hashchange', requestUpdate);
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(requestUpdate);
      for (const item of targets) observer.observe(item.section);
    }

    update();
    if (location.hash) {
      const target = targets.find(item => '#' + item.id === location.hash);
      if (target) {
        window.requestAnimationFrame(() => {
          target.section.scrollIntoView({ block: 'start' });
          update();
        });
      }
    }
  }

  async function mountNavigation() {
    const current = location.pathname.split('/').pop() || 'index.html';
    const isPanel = current === 'painel.html';
    document.body.classList.add(isPanel ? 'pf-topbar-layout' : 'pf-navigation-layout');

    const isCurrentPage = href =>
      href === current ||
      (current === 'detalhe.html' && href === 'index.html#sacoloes') ||
      (['pedido.html', 'pagamento.html'].includes(current) && href === 'pedidos.html');

    let panelLink;
    let contaContainer;
    let contaTitle;

    if (!isPanel) {
      const sidebar = document.createElement('nav');
      sidebar.id = 'pf-sidebar';
      sidebar.className = 'pf-sidebar';
      sidebar.setAttribute('aria-label', 'Navegação do PoupeFruti');
      const brand = document.createElement('a');
      brand.className = 'pf-sidebar-brand';
      brand.href = 'index.html';
      brand.append('Poupe');
      const accent = document.createElement('b');
      accent.textContent = 'Fruti';
      brand.append(accent);
      sidebar.append(brand);
      const group = (title, links) => {
        const heading = document.createElement('p');
        heading.className = 'pf-sidebar-title';
        heading.textContent = title;
        sidebar.append(heading);
        links.forEach(([label, href]) => {
          const link = document.createElement('a');
          link.textContent = label;
          link.href = href;
          if (isCurrentPage(href)) link.setAttribute('aria-current', 'page');
          sidebar.append(link);
        });
      };
      group('Explorar', [['Início', 'index.html'], ['Sacolões', 'index.html#sacoloes'], ['Como funciona', 'index.html#como-funciona']]);
      group('Comprador', [['Meus pedidos', 'pedidos.html']]);
      group('Mercados', [['Para mercados', 'mercados.html']]);
      // Painel do mercado: exclusivo de usuários vinculados a mercados aprovados e ativos.
      // O link fica oculto por padrão e só aparece após a confirmação da API.
      panelLink = document.createElement('a');
      panelLink.textContent = 'Painel do mercado';
      panelLink.href = 'painel.html';
      panelLink.style.display = 'none';
      sidebar.append(panelLink);
      // Conta: renderizado dinamicamente conforme o estado da sessão.
      contaContainer = document.createElement('div');
      contaContainer.id = 'pf-account-links';
      contaTitle = document.createElement('p');
      contaTitle.className = 'pf-sidebar-title';
      contaTitle.textContent = 'Conta';
      contaContainer.append(contaTitle);
      sidebar.append(contaContainer);

      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'pf-menu-toggle';
      toggle.textContent = '☰ Menu PoupeFruti';
      toggle.setAttribute('aria-controls', sidebar.id);
      toggle.setAttribute('aria-expanded', 'false');
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'pf-menu-close';
      close.textContent = 'Fechar ×';
      sidebar.prepend(close);
      const backdrop = document.createElement('button');
      backdrop.type = 'button';
      backdrop.className = 'pf-menu-backdrop';
      backdrop.setAttribute('aria-label', 'Fechar menu');
      function setOpen(open, restoreFocus = true) {
        sidebar.classList.toggle('is-open', open);
        backdrop.classList.toggle('is-open', open);
        toggle.setAttribute('aria-expanded', String(open));
        if (open) close.focus();
        else if (restoreFocus) toggle.focus();
      }
      toggle.addEventListener('click', () => setOpen(true));
      close.addEventListener('click', () => setOpen(false));
      backdrop.addEventListener('click', () => setOpen(false));
      sidebar.addEventListener('click', event => {
        if (event.target.closest('a') && sidebar.classList.contains('is-open')) setOpen(false, false);
      });
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && sidebar.classList.contains('is-open')) setOpen(false);
      });
      matchMedia('(min-width: 1051px)').addEventListener('change', event => {
        if (event.matches) setOpen(false, false);
      });

      // Insere a sidebar no DOM antes das consultas para que o estado da conta
      // (Entrar/Cadastrar ou Desconectar) seja renderizado imediatamente.
      document.body.prepend(toggle, sidebar, backdrop);
    } else {
      // Topbar exclusiva do painel do mercado: fica no fluxo, logo abaixo do
      // cabeçalho, e rola junto com a página (não é fixa nem sticky).
      const topbar = document.createElement('nav');
      topbar.id = 'pf-topbar';
      topbar.className = 'pf-topbar';
      topbar.setAttribute('aria-label', 'Navegação do PoupeFruti');
      const inner = document.createElement('div');
      inner.className = 'pf-topbar-inner';
      const globalRow = document.createElement('div');
      globalRow.className = 'pf-topbar-row pf-topbar-global';

      const globalLinks = [
        ['Início', 'index.html'],
        ['Sacolões', 'index.html#sacoloes'],
        ['Como funciona', 'index.html#como-funciona'],
        ['Meus pedidos', 'pedidos.html'],
        ['Para mercados', 'mercados.html']
      ];
      for (const [label, href] of globalLinks) {
        const link = document.createElement('a');
        link.className = 'pf-topbar-link';
        link.textContent = label;
        link.href = href;
        if (isCurrentPage(href)) link.setAttribute('aria-current', 'page');
        globalRow.append(link);
      }

      panelLink = document.createElement('a');
      panelLink.className = 'pf-topbar-link';
      panelLink.textContent = 'Painel do mercado';
      panelLink.href = 'painel.html';
      panelLink.style.display = 'none';
      globalRow.append(panelLink);

      contaContainer = document.createElement('div');
      contaContainer.id = 'pf-account-links';
      contaContainer.className = 'pf-topbar-account';
      contaTitle = document.createElement('span');
      contaTitle.className = 'pf-topbar-label';
      contaTitle.textContent = 'Conta';
      contaContainer.append(contaTitle);
      globalRow.append(contaContainer);
      inner.append(globalRow);

      // Aproveita o nav de seções já existente no painel como segunda linha.
      const panelSections = document.querySelector('.shell > .sidebar');
      if (panelSections) {
        panelSections.className = 'pf-topbar-sections';
        if (!panelSections.hasAttribute('aria-label')) panelSections.setAttribute('aria-label', 'Seções do painel');
        inner.append(panelSections);
        setupSectionSpy(panelSections);
      }

      const hint = document.createElement('p');
      hint.className = 'pf-topbar-hint';
      hint.setAttribute('aria-hidden', 'true');
      hint.textContent = 'Deslize para ver mais →';
      inner.append(hint);
      topbar.append(inner);

      const header = document.querySelector('body > header');
      if (header) header.insertAdjacentElement('afterend', topbar);
      else document.body.prepend(topbar);
    }

    function renderAccount(loggedIn) {
      // Mantém apenas o título; remove links/botão antigos.
      Array.from(contaContainer.children).forEach(child => {
        if (child !== contaTitle) contaContainer.removeChild(child);
      });
      if (loggedIn) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = isPanel ? 'pf-topbar-account-btn pf-topbar-logout' : 'pf-sidebar-account-btn pf-sidebar-logout';
        btn.textContent = 'Desconectar';
        btn.addEventListener('click', handleLogout);
        contaContainer.append(btn);
      } else {
        const loginLink = document.createElement('a');
        loginLink.className = isPanel ? 'pf-topbar-account-btn' : 'pf-sidebar-account-btn';
        loginLink.textContent = 'Entrar';
        loginLink.href = 'login.html';
        if (current === 'login.html') loginLink.setAttribute('aria-current', 'page');
        contaContainer.append(loginLink);
        const cadastroLink = document.createElement('a');
        cadastroLink.className = isPanel ? 'pf-topbar-account-btn' : 'pf-sidebar-account-btn';
        cadastroLink.textContent = 'Cadastrar';
        cadastroLink.href = 'cadastro.html';
        if (current === 'cadastro.html') cadastroLink.setAttribute('aria-current', 'page');
        contaContainer.append(cadastroLink);
      }
    }

    function handleLogout() {
      localStorage.removeItem(TOKEN_KEY);
      renderAccount(false);
      panelLink.style.display = 'none';
      if (RESTRICTED_PAGES.includes(current)) {
        window.location.replace('login.html');
      }
    }

    async function checkAuthState() {
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token) {
        renderAccount(false);
        return;
      }
      // Otimista: mostra logado enquanto confirma com a API.
      renderAccount(true);
      try {
        const response = await fetch('https://poupefruti2.onrender.com/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (response.status === 401) {
          localStorage.removeItem(TOKEN_KEY);
          renderAccount(false);
          panelLink.style.display = 'none';
          return;
        }
        if (!response.ok) {
          // Erro de servidor: mantém o estado otimista (logado).
          return;
        }
        // Token válido: permanece logado.
      } catch {
        // Falha de rede: mantém o estado atual sem deslogar.
      }
    }

    async function checkPanelAccess() {
      try {
        const token = localStorage.getItem('poupefruti_token');
        if (!token) return;
        const response = await fetch('https://poupefruti2.onrender.com/api/market/me', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!response.ok) return;
        const markets = await response.json();
        const allowed = Array.isArray(markets) &&
          markets.some(market => market.is_verified === true && market.is_active === true);
        if (allowed) {
          panelLink.style.display = '';
          if (current === 'painel.html') panelLink.setAttribute('aria-current', 'page');
        }
      } catch {
        // API indisponível: mantém o link oculto.
      }
    }

    // Verifica o estado da sessão e, em seguida, a liberação do painel.
    await checkAuthState();
    await checkPanelAccess();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountNavigation);
  else mountNavigation();
})();
