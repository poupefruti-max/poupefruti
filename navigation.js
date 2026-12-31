(() => {
  const TOKEN_KEY = 'poupefruti_token';
  // Páginas restritas: ao desconectar, redirecionam para login.html.
  const RESTRICTED_PAGES = ['painel.html', 'pedidos.html', 'pedido.html', 'pagamento.html'];

  // Estado de autenticação compartilhado com as páginas (ex.: detalhe.html precisa do usuário).
  let currentUser = null;
  let isLoggedIn = false;
  const authListeners = [];
  function notifyAuth() {
    authListeners.forEach(cb => { try { cb({ user: currentUser, isLoggedIn }); } catch {} });
  }

  window.PFNav = {
    get user() { return currentUser; },
    get isLoggedIn() { return isLoggedIn; },
    onAuthChange(cb) { authListeners.push(cb); },
  };

  // Seção ativa do painel (scroll-spy nas âncoras internas do .sidebar).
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

  // Retorna o elemento interno do header onde os containers de navegação devem ser inseridos.
  function getHeaderInner(header) {
    const inner = header.querySelector('.wrap, .nav, .container');
    return inner || header;
  }

  // Encontra (ou cria) o container de links principais dentro do header existente.
  // Remove classes legadas (links, nav-links, account-actions) que colidem com o CSS compartilhado.
  function getLinksContainer(header) {
    const existing = header.querySelector('nav.links, nav.pf-nav-links, [data-pf="nav-links"]');
    if (existing) {
      existing.classList.remove('links', 'nav-links', 'account-actions');
      existing.classList.add('pf-nav-links');
      existing.setAttribute('aria-label', 'Navegação principal');
      return existing;
    }
    const el = document.createElement('nav');
    el.className = 'pf-nav-links';
    el.setAttribute('aria-label', 'Navegação principal');
    el.setAttribute('data-pf', 'nav-links');
    const inner = getHeaderInner(header);
    const brand = inner.querySelector('.brand');
    if (brand) brand.insertAdjacentElement('afterend', el);
    else inner.append(el);
    return el;
  }

  // Encontra (ou cria) o container de conta dentro do header existente.
  function getAccountContainer(header) {
    const existing = header.querySelector('#account-actions, .account-actions, [data-pf="account"], .pf-account');
    if (existing) {
      existing.classList.remove('links', 'nav-links', 'account-actions');
      existing.classList.add('pf-account');
      existing.setAttribute('data-pf', 'account');
      return existing;
    }
    const el = document.createElement('nav');
    el.className = 'pf-account';
    el.setAttribute('data-pf', 'account');
    const inner = getHeaderInner(header);
    inner.append(el);
    return el;
  }

  // Ajusta o layout do header: em telas estreitas (≤1024px) o header vira 2 linhas
  // dentro do MESMO <header>, sem criar barra separada.
  function setupHeaderLayout(header) {
    const inner = getHeaderInner(header);
    // Apenas ajusta se ainda não tiver sido configurado.
    if (inner.dataset.pfHeaderLayout) return;
    inner.dataset.pfHeaderLayout = '1';
    inner.style.display = 'flex';
    inner.style.flexWrap = 'wrap';
    inner.style.alignItems = 'center';
    inner.style.height = 'auto';
    inner.style.minHeight = '0';
    const nav = header.querySelector('.nav') || inner;
    if (nav && nav !== inner) {
      nav.style.display = 'flex';
      nav.style.flexWrap = 'wrap';
      nav.style.alignItems = 'center';
      nav.style.height = 'auto';
      nav.style.minHeight = '0';
    }
    header.style.height = 'auto';
    header.style.minHeight = '0';
  }

  async function mountNavigation() {
    const current = location.pathname.split('/').pop() || 'index.html';
    const header = document.querySelector('body > header');
    if (!header) return;

    setupHeaderLayout(header);

    const linksContainer = getLinksContainer(header);
    const accountContainer = getAccountContainer(header);

    const isCurrentPage = href =>
      href === current ||
      (current === 'detalhe.html' && href === 'index.html#sacoloes') ||
      (['pedido.html', 'pagamento.html'].includes(current) && href === 'pedidos.html');

    // Links globais (renderizados exatamente uma vez, dentro do header).
    linksContainer.replaceChildren();
    const globalLinks = [
      ['Início', 'index.html'],
      ['Sacolões', 'index.html#sacoloes'],
      ['Como funciona', 'index.html#como-funciona'],
      ['Meus pedidos', 'pedidos.html'],
      ['Para mercados', 'mercados.html'],
    ];
    for (const [label, href] of globalLinks) {
      const link = document.createElement('a');
      link.className = 'pf-nav-link';
      link.textContent = label;
      link.href = href;
      if (isCurrentPage(href)) link.setAttribute('aria-current', 'page');
      linksContainer.append(link);
    }

    // Painel do mercado: oculto por padrão, aparece após confirmação da API.
    const panelLink = document.createElement('a');
    panelLink.className = 'pf-nav-link';
    panelLink.textContent = 'Painel do mercado';
    panelLink.href = 'painel.html';
    panelLink.style.display = 'none';
    linksContainer.append(panelLink);

    // Conta: renderizada dinamicamente dentro do header (exatamente uma vez).
    // Sem rótulo "CONTA" — ele é redundante e ocupa largura preciosa.
    accountContainer.replaceChildren();

    function renderAccount(loggedIn, user) {
      accountContainer.replaceChildren();
      if (loggedIn) {
        const email = document.createElement('span');
        email.className = 'pf-account-email';
        email.textContent = user && user.email ? user.email : 'Minha conta';
        email.title = user && user.email ? user.email : '';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pf-account-logout';
        btn.textContent = 'Sair';
        btn.addEventListener('click', handleLogout);
        accountContainer.append(email, btn);
      } else {
        const loginLink = document.createElement('a');
        loginLink.className = 'pf-account-btn';
        loginLink.textContent = 'Entrar';
        loginLink.href = 'login.html';
        if (current === 'login.html') loginLink.setAttribute('aria-current', 'page');
        accountContainer.append(loginLink);
        const cadastroLink = document.createElement('a');
        cadastroLink.className = 'pf-account-btn';
        cadastroLink.textContent = 'Cadastrar';
        cadastroLink.href = 'cadastro.html';
        if (current === 'cadastro.html') cadastroLink.setAttribute('aria-current', 'page');
        accountContainer.append(cadastroLink);
      }
    }

    function handleLogout() {
      localStorage.removeItem(TOKEN_KEY);
      currentUser = null;
      isLoggedIn = false;
      renderAccount(false, null);
      panelLink.style.display = 'none';
      notifyAuth();
      if (RESTRICTED_PAGES.includes(current)) {
        window.location.replace('login.html');
      }
    }

    async function checkAuthState() {
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token) {
        isLoggedIn = false;
        currentUser = null;
        renderAccount(false, null);
        notifyAuth();
        return;
      }
      // Otimista: mostra logado enquanto confirma com a API.
      isLoggedIn = true;
      renderAccount(true, null);
      notifyAuth();
      try {
        const response = await fetch('https://poupefruti2.onrender.com/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (response.status === 401) {
          localStorage.removeItem(TOKEN_KEY);
          isLoggedIn = false;
          currentUser = null;
          renderAccount(false, null);
          panelLink.style.display = 'none';
          notifyAuth();
          return;
        }
        if (!response.ok) {
          // Erro de servidor: mantém o estado otimista (logado).
          return;
        }
        const result = await response.json();
        if (result.user?.email) {
          currentUser = result.user;
          isLoggedIn = true;
          renderAccount(true, currentUser);
          notifyAuth();
        }
      } catch {
        // Falha de rede: mantém o estado atual sem deslogar.
      }
    }

    async function checkPanelAccess() {
      try {
        const token = localStorage.getItem(TOKEN_KEY);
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

    // painel.html: manter .sidebar como menu lateral de seções (não como segunda barra global).
    if (current === 'painel.html') {
      const sidebar = document.querySelector('.shell > .sidebar');
      if (sidebar) {
        if (!sidebar.hasAttribute('aria-label')) sidebar.setAttribute('aria-label', 'Seções do painel');
        setupSectionSpy(sidebar);
      }
    }

    await checkAuthState();
    await checkPanelAccess();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountNavigation);
  else mountNavigation();
})();
