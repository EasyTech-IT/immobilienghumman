# Immobilien Ghumman Design System

This documents the existing visual system; it does not introduce a redesign.

## Public website

- Brand direction: modern, regional, trustworthy, and user-friendly.
- Primary blue: `#3070a0`; darker blue: `#1e5a88`; accent blue: `#4a8fc4`.
- Main text: `#1e293b`; secondary text: `#475569`; muted text: `#64748b`.
- Surfaces: white and `#f8fafd`; borders: `#e2e8f0`.
- Typography: locally served Montserrat, with system sans-serif fallbacks.
- `premium.css` owns the current public tokens. `styles.css` and
  `immobilien-styles.css` retain matching fallback aliases for older pages.
- The high-contrast preference intentionally replaces the primary color with a stronger system-facing blue.

## Admin

- The admin workspace intentionally uses a separate operations palette:
  navy `#1a3a5c`, accent blue `#2196f3`, background `#f4f6fa`.
- Shared admin layout and navigation live in `admin/_sidebar.php`.

## Motion and interaction

- Respect `prefers-reduced-motion` by removing reveal, transform, and decorative animation.
- Keep concise color/background feedback for interactive state changes.
- Keep visible keyboard focus and the public skip link targeted at the shared main landmark.
