# Development notes

[简体中文](./DEVELOPMENT.zh-CN.md) | English

The user-facing documentation is [English](../README.md) / [简体中文](../README.zh-CN.md).
Installation instructions are in the READMEs; the declared compatibility range is
in the package manifest.

## Extension boundary

The module, optional `sidebarRightTabs` / `sidebarRight` services, locale
registration and React lifecycle use DSH extension APIs. React is owned by the
additive `shell.overlay` slot and portals into the sidebar. The plugin does not
allocate a manual React root, consume `shell.bottom`, replace the sidebar root
or access private stores. The Host entry is a no-op.

**Placement uses a DOM compatibility adapter, not a dedicated official sidebar
extension point.** The adapter finds the mounted session's visible panel through
`data-sidebar-right-*` attributes and validates its first content child through
`data-dockkit-host` / `data-dockkit-empty`. It reserves 40 px of right padding
inside that child without changing the outer panel's width. Generated class
names are not used. Unsupported host structure leaves the panel untouched and
logs a warning; host changes can require an adapter update.

The public controller has no active-tab subscription. DOM mutations and user
interaction trigger a fresh `sidebarRight.active()` read. Session changes, panel
replacement and unmounting release observers, listeners, portal nodes and styles.
Inline padding is restored only while the adapter still owns the applied value,
so later writes by other code survive cleanup.

## Navigation and accessibility

Guide entries retain registry order. Selecting another kind calls
`sidebarRight.openTab()` to open or reveal its tab without replacing the current tab. Selecting the
same kind retains that tab and expands the sidebar only if collapsed. Failed
navigation shows a localized, retryable alert. Buttons expose labels, pressed
state, native keyboard interaction and a visible focus outline.

English and Chinese locale resources provide plugin metadata and rail messages.
Feature titles and descriptions come from their sidebar providers; providers
own those translations. Profiles without the optional services still boot.

## Checks

To test a checkout, open **Plugins → Add plugin** in DSH and select its directory.
Disable any older unscoped installation first to avoid mounting both copies.

```sh
npm run check
npm test
npm pack
```

The Node tests use a mocked host to check entry loading, sidebar mounting,
navigation and cleanup. After changing the DOM adapter, also check the layout
and interactions in DSH.
