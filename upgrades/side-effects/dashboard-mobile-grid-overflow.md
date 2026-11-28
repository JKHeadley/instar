# Side-Effects Review — Dashboard phone width

**Version / slug:** dashboard-mobile-grid-overflow
**Date:** 2026-11-28

## Summary of the change

The legacy dashboard uses a mobile grid track that can shrink to the viewport. On the project review page, the existing header previously grew the track to 500 pixels at a 390-pixel viewport.

## Decision-point inventory

The change affects CSS grid sizing. It adds no decision points.

## 1. Over-block

The grid change has no block or allow surface.

## 2. Under-block

A descendant with a fixed width could still overflow independently. In the signed-in project review, the document scroll width equals the viewport at 390 and 1280 pixels.

## 3. Level-of-abstraction fit

The shared legacy dashboard grid owns the mobile track sizing.

## 4. Signal vs authority compliance

The CSS change has no effect on authorization or information flow. See [Signal vs Authority](../../docs/signal-vs-authority.md).

## 4b. Judgment-point check

The change adds no judgment points.

## 5. Interactions

The rule applies at widths up to 768 pixels. Existing tab navigation, the dashboard PIN, and form controls keep their behavior.

## 6. External surfaces

People see the narrower legacy dashboard grid on mobile. The server API and stored data are unaffected.

## 6b. Operator-surface quality

The review remains readable and selectable. Both controls measure 44 pixels high in the 390-pixel browser check.

## 6c. Delight the user

Chrome at 390 pixels measured 500 pixels of scroll width before the patch and 390 afterwards. At 1280 pixels, the page fits. The signed-in source selection refreshed successfully. The title, purpose quote, and selection controls read in order within the phone screen. The fix leaves the typography and desktop layout in place.

- Before: docs/specs/reports/dashboard-mobile-grid-overflow/before-390.png
- After: docs/specs/reports/dashboard-mobile-grid-overflow/after-390.png

## 7. Multi-machine posture

The rule ships in the static dashboard on each machine. No state is stored or replicated.

## 8. Rollback cost

Revert the CSS line. No migration or repair is needed.

## Conclusion

The change corrects the inherited mobile overflow at the grid that caused it.

## Second-pass review

**Reviewer:** Pipeline Strategy

Concurred after viewing `before-390.png` and `after-390.png` and comparing the two 1280-pixel captures. The project review and Refresh fit at phone width. The existing narrow header can still partially overlap its status pill.
