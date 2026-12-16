window.__ModuleLoader__.load({
  id: '@nanoai-dev/dsh-desktop-sidebar-rail',
  factory(require) {
    const React = require('react');
    const { createPortal } = require('react-dom');
    const h = React.createElement;
    const PANEL = '[data-sidebar-right-panel][data-sidebar-right-open]';
    const WIDTH = 40;
    const css = `
.dsr-rail{box-sizing:border-box;pointer-events:auto;position:absolute;top:0;right:0;bottom:0;z-index:11;display:flex;flex-direction:column;align-items:center;gap:4px;width:40px;padding:8px 3px;overflow-y:auto;border-left:1px solid var(--dsw-alias-border-l3);color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);font:inherit}
.dsr-rail button{appearance:none;flex:none;display:flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;border:1px solid transparent;border-radius:6px;color:inherit;background:transparent;cursor:pointer}
.dsr-rail button:hover{background:var(--dsw-alias-button-secondary-hover)}
.dsr-rail button[aria-pressed=true]{background:var(--dsw-alias-button-secondary-hover);border-color:var(--dsw-alias-border-l3)}
.dsr-rail button:focus-visible{outline:2px solid var(--dsw-alias-button-info-fill);outline-offset:1px}
.dsr-rail .dsr-icon{display:block;width:16px;height:16px}
.dsr-rail .dsr-fallback{border:1px solid currentColor;border-radius:3px}
.dsr-error{flex:none;font-size:12px;overflow-wrap:anywhere;color:inherit}
`;
    // DOM compatibility boundary. Never touch frame width, private stores or
    // hashed class names. Release only the inline values this adapter still owns.
    function reserve(body) {
      const previous = body.style.getPropertyValue('padding-right');
      const priority = body.style.getPropertyPriority('padding-right');
      const value = `calc(${getComputedStyle(body).paddingRight} + ${WIDTH}px)`;
      body.style.setProperty('padding-right', value, 'important');
      const applied = body.style.getPropertyValue('padding-right');
      return () => {
        if (body.style.getPropertyValue('padding-right') !== applied ||
            body.style.getPropertyPriority('padding-right') !== 'important') return;
        if (previous) body.style.setProperty('padding-right', previous, priority);
        else body.style.removeProperty('padding-right');
      };
    }
    function usePanel(session, enabled, sidebar, remember) {
      const [mount, setMount] = React.useState(null);
      const [active, setActive] = React.useState(undefined);
      React.useLayoutEffect(() => {
        if (!session || !enabled) return;
        let target, body, container, release, frame, warning;
        let disposed = false, warned = false;
        const eligible = (panel) => panel?.isConnected && panel.matches(PANEL) &&
          panel.dataset.sidebarRightSession === session && !panel.closest('[hidden], [aria-hidden="true"]');
        const detach = () => {
          container?.remove();
          release?.();
          target = body = container = release = undefined;
        };
        const sync = () => {
          frame = undefined;
          if (disposed) return;
          const panel = eligible(target) ? target : [...document.querySelectorAll(PANEL)].find(eligible);
          const nextBody = panel?.firstElementChild;
          const supported = nextBody && !nextBody.hasAttribute('data-dsr-mount') &&
            nextBody.querySelector('[data-dockkit-host], [data-dockkit-empty]');
          if (!supported) {
            detach();
            setMount(null);
            setActive(undefined);
            if (!warned && warning === undefined && sidebar.isExpanded()) warning = setTimeout(() => {
              warning = undefined;
              warned = true;
              console.warn('[dsh-desktop-sidebar-rail] No compatible visible sidebar panel found; DOM rail was not mounted.');
            }, 1000);
            return;
          }
          clearTimeout(warning);
          warning = undefined;
          if (panel !== target || nextBody !== body || !container?.isConnected) {
            detach();
            target = panel;
            body = nextBody;
            release = reserve(body);
            container = document.createElement('div');
            container.setAttribute('data-dsr-mount', '');
            panel.append(container);
            setMount(container);
          }
          // No public active-tab subscription exists. DOM changes only wake up
          // this read; the active kind still comes from the public controller.
          const current = sidebar.active();
          remember(session, current);
          setActive(current?.kind);
        };
        const schedule = () => {
          if (!disposed && frame === undefined) frame = requestAnimationFrame(sync);
        };
        const observer = new MutationObserver((records) => {
          if (records.some((record) => !record.target.closest?.('[data-dsr-mount]'))) schedule();
        });
        observer.observe(document.body, {
          subtree: true, childList: true, attributes: true,
          attributeFilter: ['hidden', 'aria-hidden', 'aria-selected', 'data-active',
            'data-sidebar-right-open', 'data-sidebar-right-panel', 'data-sidebar-right-session'],
        });
        document.addEventListener('click', schedule, true);
        document.addEventListener('focusin', schedule, true);
        schedule();
        return () => {
          disposed = true;
          observer.disconnect();
          document.removeEventListener('click', schedule, true);
          document.removeEventListener('focusin', schedule, true);
          if (frame !== undefined) cancelAnimationFrame(frame);
          clearTimeout(warning);
          detach();
        };
      }, [session, enabled, sidebar]);
      return [mount, active];
    }
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register('desktopSidebarRail', {
          en: { rail: 'Sidebar features', failed: 'Could not open this feature. Try again.' },
          zh: { rail: '侧栏功能栏', failed: '无法打开此功能，请重试。' },
        }));
        ctx.inject(['sidebarRightTabs', 'sidebarRight'], (scope) => {
          const tabs = scope.sidebarRightTabs;
          const sidebar = scope.sidebarRight;
          const recent = new Map();
          const key = (session, kind) => `${session}\u0000${kind}`;
          // DSH exposes no page discriminator in openTabs; its sidebar address
          // convention distinguishes pages from resources and transient content.
          const isPage = (tab) => tab?.contentId?.startsWith('sidebar://') && !tab.contentId.includes('/content/');
          const remember = (session, tab) => {
            if (tab && isPage(tab)) recent.set(key(session, tab.kind), tab.id);
          };
          function Rail({ t }) {
            const session = React.useSyncExternalStore(
              (notify) => sidebar.mounted.subscribe(notify),
              () => sidebar.mounted.getSnapshot(),
            );
            const entries = React.useSyncExternalStore(
              (notify) => tabs.subscribe(notify), () => tabs.guide(),
            );
            const [mount, active] = usePanel(session, entries.length > 0, sidebar, remember);
            const [failed, setFailed] = React.useState(false);
            React.useEffect(() => setFailed(false), [session]);
            if (!session || !entries.length || !mount?.isConnected) return null;
            const pick = (entry) => {
              setFailed(false);
              try {
                const current = sidebar.active();
                remember(session, current);
                if (current?.kind === entry.kind && isPage(current)) {
                  if (!sidebar.isExpanded()) sidebar.toggleExpanded();
                  return;
                }
                const opened = sidebar.openTabs?.getSnapshot() ?? [];
                for (const [savedKey, id] of recent) {
                  if (!opened.some(tab => key(tab.sessionId, tab.kind) === savedKey && tab.tabId === id)) recent.delete(savedKey);
                }
                const matches = opened.filter(tab => tab.sessionId === session && tab.kind === entry.kind && isPage(tab));
                const target = matches.find(tab => tab.tabId === recent.get(key(session, entry.kind))) ?? matches[0];
                if (target) {
                  sidebar.focus(target.tabId);
                  if (!sidebar.isExpanded()) sidebar.toggleExpanded();
                } else sidebar.openTab(entry.kind, { revealIfOpened: true });
              } catch {
                setFailed(true);
              }
            };
            return createPortal(h(React.Fragment, null,
              h('style', null, css),
              h('nav', { className: 'dsr-rail', 'aria-label': t('rail') },
                entries.map((entry) => {
                  const title = entry.title();
                  const description = entry.description?.();
                  return h('button', {
                    key: `${entry.providerId}\u0000${entry.id}`,
                    type: 'button', 'data-dsr-kind': entry.kind,
                    'aria-label': title, 'aria-pressed': active === entry.kind,
                    title: description ? `${title}\n${description}` : title,
                    onClick: () => pick(entry),
                  }, entry.icon ? h(entry.icon, { size: 16, className: 'dsr-icon', 'aria-hidden': true })
                    : h('span', { className: 'dsr-icon dsr-fallback', 'aria-hidden': true }));
                }),
                failed && h('span', { className: 'dsr-error', role: 'alert' }, t('failed')),
              ),
            ), mount);
          }
          scope.slots.inject('shell.overlay', () => scope.slots.register({
            name: 'shell.overlay', id: 'dsh-desktop-sidebar-rail', locale: 'desktopSidebarRail',
          }, Rail));
        });
      },
    };
  },
});
