// AURA phase 1: the header's two shopping doors and the saved-items drawer.
//  - The heart opens the visitor's saved products (MarketplaceContext favorites, kept on this device) in a drawer that
//    slides in from the end side (the left in Hebrew), opposite the menu. Each row links to the product's page and can
//    be taken out of the list; "כל השמורים" opens /saved, which keeps the share link.
//  - The bag shows only when the site's own cart holds something (CartContext): it opens the existing cart drawer, its
//    guest checkout untouched. A product sold through a store link never enters that cart, so the bag stays hidden on a
//    usual visit, and the site shows no cart, total or shipping line it cannot back.
// Nothing here writes anything new: the heart's list and the cart are the same state the rest of the site uses.
import React, { useEffect, useRef } from "react";
import { Heart, ShoppingBag, Trash2, X } from "lucide-react";
import { Go, Img, PriceLine, sized, useL } from "./kit";
import { useMarketplace } from "../../context/MarketplaceContext";
import { useCart } from "../../context/CartContext";
import { editorialTitle, imageCandidates } from "../../lib/v2/editorial.js";
import { productPath } from "../../lib/acquisition.js";
import { savedProducts } from "../../lib/savedProducts.js";

/** A small count over a header icon; nothing at zero. Numbers read left to right in Hebrew too. */
function CountBadge({ n }) {
  if (!n) return null;
  return <span className="aura-count" dir="ltr" aria-hidden="true">{n > 99 ? "99+" : n}</span>;
}

/** The heart in the header: the count of saved products the site lists, opening the drawer. */
export function HeaderSaved({ graph, open, onToggle, opener }) {
  const { L } = useL();
  const { favorites } = useMarketplace();
  const n = savedProducts(favorites, graph, 999).length;
  const label = n ? L(`השמורים שלי, ${n}`, `My saved items, ${n}`) : L("השמורים שלי", "My saved items");
  return (
    <button ref={opener} type="button" className="lx-top-icon aura-top-icon" data-notip onClick={onToggle} aria-label={label} aria-expanded={open} aria-controls="aura-saved" aria-haspopup="dialog">
      <Heart size={22} strokeWidth={1.6} aria-hidden="true" />
      <CountBadge n={n} />
    </button>
  );
}

/** The bag: only while the site's own cart holds something; it opens the existing cart drawer. */
export function HeaderBag() {
  const { L } = useL();
  const { cartCount, setIsOpen } = useCart();
  if (!cartCount) return null;
  return (
    <button type="button" className="lx-top-icon aura-top-icon" data-notip onClick={() => setIsOpen(true)} aria-label={L(`הסל, ${cartCount}`, `Bag, ${cartCount}`)} aria-haspopup="dialog">
      <ShoppingBag size={22} strokeWidth={1.6} aria-hidden="true" />
      <CountBadge n={cartCount} />
    </button>
  );
}

/** The saved-items drawer. Escape, the scrim and the close button close it and return focus to the heart. */
export function SavedDrawer({ open, onClose, graph, opener }) {
  const { L } = useL();
  const { favorites, toggleFavorite, showToast } = useMarketplace();
  const panel = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") { onClose(); opener?.current?.focus(); return; }
      if (e.key !== "Tab" || !panel.current) return;
      // Keep the keyboard inside the drawer while it is open.
      const f = [...panel.current.querySelectorAll('a[href], button:not([disabled])')];
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    panel.current?.querySelector(".aura-drawer-close")?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose, opener]);
  if (!open) return null;
  const items = savedProducts(favorites, graph);
  const close = () => { onClose(); opener?.current?.focus(); };
  return (
    <>
      <div className="aura-scrim" onClick={onClose} aria-hidden="true" />
      <aside ref={panel} id="aura-saved" className="aura-drawer" role="dialog" aria-modal="true" aria-labelledby="aura-saved-title">
        <div className="aura-drawer-head">
          <h2 id="aura-saved-title" className="aura-drawer-title">
            <Heart size={18} strokeWidth={1.8} aria-hidden="true" />
            {L("השמורים שלי", "My saved items")}
            {items.length ? <span className="aura-drawer-n" dir="ltr">{items.length}</span> : null}
          </h2>
          <button type="button" className="aura-drawer-close" onClick={close} aria-label={L("סגירה", "Close")}><X size={22} strokeWidth={1.6} /></button>
        </div>
        {items.length ? (
          <ul className="aura-drawer-list">
            {items.map((p) => {
              const title = editorialTitle(p);
              const src = imageCandidates(p)[0];
              return (
                <li key={p.id} className="aura-saved-row">
                  <Go to={productPath(p.id)} onClick={onClose} className="aura-saved-pic" aria-label={title}>
                    {src ? <Img src={sized(src, 200)} alt="" /> : null}
                  </Go>
                  <div className="aura-saved-text">
                    <Go to={productPath(p.id)} onClick={onClose} className="aura-saved-name lx-clamp-2">{title}</Go>
                    <div className="aura-saved-price"><PriceLine product={p} /></div>
                  </div>
                  <button type="button" className="aura-saved-remove" onClick={() => { toggleFavorite(p.id); showToast?.(L("הוסר מהשמורים", "Removed from saved")); }} aria-label={L(`הסרת ${title} מהשמורים`, `Remove ${title} from saved`)}>
                    <Trash2 size={17} strokeWidth={1.6} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="aura-drawer-empty">
            <Heart size={30} strokeWidth={1.4} aria-hidden="true" />
            <p className="aura-drawer-empty-title">{L("כאן נשמרים המוצרים שאהבת", "Your saved products live here")}</p>
            <p className="aura-drawer-empty-body">{L("לחיצה על הלב בכל מוצר שומרת אותו כאן, במכשיר הזה.", "Tap the heart on any product to keep it here, on this device.")}</p>
            <Go to="/products" onClick={onClose} className="aura-drawer-btn">{L("לחנות", "To the shop")}</Go>
          </div>
        )}
        {items.length ? (
          <div className="aura-drawer-foot">
            <Go to="/saved" onClick={onClose} className="aura-drawer-btn">{L("לכל השמורים ולשיתוף הרשימה", "All saved items and sharing")}</Go>
            <p className="aura-drawer-note">{L("נשמר במכשיר הזה. כל מוצר נקנה ישירות בחנות שלו.", "Kept on this device. Each product is bought at its own store.")}</p>
          </div>
        ) : null}
      </aside>
    </>
  );
}
