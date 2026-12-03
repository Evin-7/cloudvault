# CloudVault design system

CloudVault uses one semantic token layer and shared interaction patterns across the existing React routes. The system is intentionally built on the current React, Tailwind 4, Sonner, Lucide and CSS stack; it does not add another component framework.

## Tokens and themes

Semantic CSS variables live in `web/src/index.css` and are exposed to Tailwind utilities through `@theme inline`.

| Token | Light | Dark |
|---|---|---|
| Application canvas | `#F8FAFC` | `#0B1120` |
| Surface | `#FFFFFF` | `#111827` |
| Elevated surface | `#FFFFFF` | `#1E293B` |
| Primary text | `#0F172A` | `#F1F5F9` |
| Secondary text | `#64748B` | `#94A3B8` |
| Border | `#E2E8F0` | `#263244` |
| Primary | `#2563EB` | `#3B82F6` |
| Success | `#16A34A` | `#4ADE80` |
| Danger | `#DC2626` | `#F87171` |
| Warning | `#D97706` | `#FBBF24` |

Theme preference is cached as `cloudvault-theme` to avoid a light-to-dark flash; the workspace preference remains authoritative and updates the cache after it loads. Tailwind utility examples include `bg-canvas`, `bg-surface`, `text-text-primary`, `text-text-secondary`, `border-border`, `bg-brand`, and `rounded-ui`.

Spacing follows a 4px scale (`--space-1` through `--space-12`). Radius, type, shadow, and layer tokens are also centralized. Dense document metadata uses the shared 10–12px scale; regular labels and controls use 12–14px, with 14px as the body baseline. Navigation remains consistent in the shared application shell.

## Shared UI patterns

- `Button` provides primary, secondary, outline, ghost and destructive variants with small, medium and large sizes. `loading` disables repeat submission and shows a spinner without changing the control width.
- `IconButton` requires an accessible `label` and standardizes icon-only controls.
- `StatusBadge` maps document, membership and audit status values to consistent semantic colors.
- Existing `.panel`, `.page-heading`, `.empty-state`, `.table-state`, `.document-table`, `.button`, `.icon-button`, `.status-pill`, and `.skeleton` classes remain shared across all route pages so the established app flows do not need duplicate implementations.
- `ConfirmationProvider` and `useConfirmation()` provide a reusable, keyboard-operable alert dialog for archive, trash, folder removal, and permanent deletion.

```tsx
<Button variant="primary" loading={saving} loadingLabel="Saving…">Save changes</Button>
<StatusBadge status="ARCHIVED" />
```

## Snackbar behavior and errors

`ThemeAwareToaster` is mounted once in `web/src/main.tsx` at bottom-right. It follows the active theme, caps the stack at three, uses neutral surfaces with semantic Lucide icons, supports manual close, and moves inside the mobile safe area. Success, info, warning, error and loading helpers are centralized in `web/src/lib/feedback.tsx`; durations are 3.6s, 4s, 5s, 7s and until dismissed, respectively. Identical errors are deduplicated for concurrent operations.

`normalizeApiError()` in `web/src/lib/apiErrors.ts` maps common HTTP, timeout, network and service failures to concise messages. Query failures use one QueryCache notification after retries; mutations show a single operation-aware notification. The Axios interceptor only refreshes sessions and never emits UI messages. Server exception text is not surfaced.

Form validation runs centrally in `FormValidation`: browser validation bubbles are disabled, invalid controls receive `aria-invalid`, the first invalid control gets focus, and one concise snackbar reports the issue. The message is also connected to invalid fields with a visually hidden `aria-describedby` element. Validation is not rendered as red text under fields.

## Dialogs, layering and interaction

Dialogs use a shared darkened backdrop, consistent heading/body/footer layout, Escape and backdrop dismissal, keyboard focus containment, body-scroll locking, and focus restoration. Destructive operations require a descriptive confirmation; permanent deletion explicitly states that recovery is not possible. The dialog remains below the snackbar layer so feedback is visible while it is open.

Layer order: app navigation and menus `20–30`; legacy command dialogs `50`; confirmation dialog `1000`; global snackbars `1200`. Reduced-motion preferences minimize transitions.

## Responsive and accessibility rules

The shared app shell adapts at 1050px and 760px, with compact phone rules at 420px. Data tables remain inside horizontal scroll regions where columns cannot fit; card and single-column layouts are used on small viewports. Toasts respect mobile safe areas. Controls retain visible keyboard focus and practical touch targets.

Pages use semantic headings and explicit field labels or accessible names. Icon-only controls require labels. Status is communicated with text as well as color. Dialogs use `role="alertdialog"`, `aria-modal`, and linked title/description. Reduced motion is respected globally.

## Updating the system

Change a semantic variable or shared component before adding a one-off color, radius, type size, or interaction rule. Keep route-specific layout in its existing page/component structure, but use the shared controls and patterns for equivalent interactions. Add regression coverage when changing validation, feedback, dialogs, or theme behavior.
