(() => {
  function mountNavigation() {
    const current = location.pathname.split('/').pop() || 'index.html';
    document.body.classList.add('pf-navigation-layout');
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
        if (href === current || (current === 'detalhe.html' && href === 'index.html#sacoloes') ||
          (['pedido.html', 'pagamento.html'].includes(current) && href === 'pedidos.html')) link.setAttribute('aria-current', 'page');
        sidebar.append(link);
      });
    };
    group('Explorar', [['Início', 'index.html'], ['Sacolões', 'index.html#sacoloes'], ['Como funciona', 'index.html#como-funciona']]);
    group('Comprador', [['Meus pedidos', 'pedidos.html']]);
    group('Mercados', [['Para mercados', 'mercados.html']]);
    // Painel do mercado: exclusivo de usuários vinculados a mercados aprovados e ativos.
    // O link fica oculto por padrão e só aparece após a confirmação da API.
    const panelLink = document.createElement('a');
    panelLink.textContent = 'Painel do mercado';
    panelLink.href = 'painel.html';
    panelLink.style.display = 'none';
    sidebar.append(panelLink);
    group('Conta', [['Entrar', 'login.html'], ['Cadastrar', 'cadastro.html']]);
    const panelSections = current === 'painel.html' && document.querySelector('.shell > .sidebar');
    if (panelSections) sidebar.append(panelSections);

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
    // Consulta a API uma vez por página: mostra o link do painel apenas para
    // quem tem pelo menos um mercado aprovado (is_verified) e ativo (is_active).
    // Sem token, resposta inválida, erro de rede ou nenhum mercado aprovado,
    // o link permanece oculto.
    async function checkPanelAccess() {
      try {
        const token = localStorage.getItem('poupefruti_token');
        if (!token) return;
        const response = await fetch('https://poupefruti2.onrender.com/api/market/me', {
          headers: { Authorization: 'Bearer ' + token }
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
    checkPanelAccess();

    document.body.prepend(toggle, sidebar, backdrop);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountNavigation);
  else mountNavigation();
})();
