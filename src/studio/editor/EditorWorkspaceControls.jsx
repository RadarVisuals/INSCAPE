import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import useDeferredFocusReturn from '../../ui/useDeferredFocusReturn.js';

export function EditorSelectMenu({ flat = false, compact = false, aboveToolbar = false, defaultValue, label, onChange, onPreview, options, triggerPrefix, value, palette, disabled = false, className = 'studio__rail-select' }) {
  const [open, setOpen] = useState(false); const [position, setPosition] = useState(null); const [activeIndex, setActiveIndex] = useState(0);
  const triggerRef = useRef(null); const menuRef = useRef(null); const optionRefs = useRef([]);
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value)); const selectedLabel = options[selectedIndex]?.label || label;
  const previewOption = option => onPreview?.(option.disabled || option.value === value ? null : option.value);
  const { restoreFocus, cancelFocusReturn } = useDeferredFocusReturn();
  const close = useCallback((focus = false) => { cancelFocusReturn(); setOpen(false); if (focus) restoreFocus(triggerRef.current); }, [cancelFocusReturn, restoreFocus]);
  const show = () => {
    cancelFocusReturn();
    const rect = triggerRef.current?.getBoundingClientRect(); if (!rect) return;
    const toolbar = aboveToolbar && triggerRef.current.closest('.editor-object-toolbar');
    const anchor = toolbar ? toolbar.getBoundingClientRect() : rect;
    const margin = toolbar ? 8 : 12, gap = 6;
    const preferredWidth = palette === 'editor' ? Math.max(toolbar ? 224 : 160, rect.width) : 252;
    const width = Math.min(preferredWidth, innerWidth - 2 * margin);
    const above = anchor.top - gap - margin, below = innerHeight - anchor.bottom - gap - margin;
    const upward = toolbar ? above >= 40 : above >= below;
    let left = toolbar ? anchor.left : anchor.right - width;
    let top = anchor.bottom + gap;
    if (toolbar && !upward) {
      if (anchor.right + gap + width <= innerWidth - margin) left = anchor.right + gap;
      else if (anchor.left - gap - width >= margin) left = anchor.left - gap - width;
      if (left !== anchor.left) top = Math.max(margin, anchor.top);
    }
    setPosition({ ...(upward ? { bottom: innerHeight - anchor.top + gap } : { top }),
      left: Math.max(margin, Math.min(left, innerWidth - width - margin)), width,
      maxHeight: Math.max(0, Math.min(360, upward ? above : innerHeight - top - margin)) });
    setActiveIndex(selectedIndex); setOpen(true);
  };
  useLayoutEffect(() => {
    if (!open) return;
    const option = optionRefs.current[activeIndex], menu = menuRef.current;
    option?.focus({ preventScroll: true });
    if (!option || !menu) return;
    const row = option.getBoundingClientRect(), bounds = menu.getBoundingClientRect();
    // Reveal keyboard selection inside this list, without scrolling its owner
    // and triggering the outside-scroll dismissal immediately after opening.
    menu.scrollTop += Math.min(0, row.top - bounds.top) + Math.max(0, row.bottom - bounds.bottom);
  }, [activeIndex, open]);
  useLayoutEffect(() => {
    if (open && !disabled && onPreview) return () => onPreview(null);
  }, [open, disabled, onPreview]);
  useEffect(() => { if (!open) return undefined; const dismiss = (event) => { if (!triggerRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) close(); }; addEventListener('pointerdown', dismiss, true); return () => removeEventListener('pointerdown', dismiss, true); }, [open, close]);
  useEffect(() => {
    if (!open) return undefined;
    // A resize comes from the window, which is no node: it always closes.
    const dismiss = () => close();
    const dismissOutside = event => { if (!menuRef.current?.contains(event.target)) close(); };
    addEventListener('resize', dismiss);
    document.addEventListener('scroll', dismissOutside, true);
    return () => {
      removeEventListener('resize', dismiss);
      document.removeEventListener('scroll', dismissOutside, true);
    };
  }, [open, close]);
  const triggerLabel = compact
    ? value === defaultValue && triggerPrefix ? triggerPrefix : selectedLabel
    : `${triggerPrefix ? `${triggerPrefix}: ` : ''}${selectedLabel}`;
  return <><button disabled={disabled} aria-expanded={open} aria-haspopup="listbox" aria-label={value === defaultValue && triggerPrefix ? label : `${label}: ${selectedLabel}`} className={className}
    onClick={() => open ? close() : show()} onKeyDown={event => { if (['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); show(); } }}
    ref={triggerRef} title={aboveToolbar ? selectedLabel : undefined} type="button"><span>{triggerLabel}</span><ChevronDown className="editor-select-chevron" size={12} aria-hidden="true" /></button>
    {open && position && !disabled && createPortal(<div className="studio__select-popover" data-toolbar-menu={aboveToolbar || undefined} data-workflow-menu={flat || undefined} data-workflow-material={flat ? "tactile" : undefined} data-workflow-finish={flat ? "flat" : undefined}
      data-workflow-palette={palette} data-menu-surface data-studio-overlay aria-label={label}
      tabIndex={-1} /* pressing the scrollbar keeps focus here, so the list stays open */
      onPointerLeave={() => onPreview?.(null)}
      onBlur={event => { if (!menuRef.current?.contains(event.relatedTarget) && !triggerRef.current?.contains(event.relatedTarget)) close(); }}
      onKeyDown={event => {
        // Escape and Tab leave the list where it was opened, on its button.
        if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); event.stopPropagation(); close(true); }
        else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setActiveIndex(index => (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length); }
        else if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); setActiveIndex(event.key === 'Home' ? 0 : options.length - 1); }
      }} ref={menuRef} role="listbox" style={position}>{!compact && <header>{label}</header>}{options.map((option, index) => <button aria-selected={option.value === value} aria-disabled={option.disabled || undefined} title={option.reason} key={option.value}
        onPointerEnter={event => {
          if (!onPreview || event.pointerType === 'touch') return;
          const row = event.currentTarget;
          if (row.ownerDocument.activeElement === row) previewOption(option);
          else row.focus({ preventScroll: true });
        }}
        onFocus={() => { setActiveIndex(index); previewOption(option); }}
        onClick={() => { if (!option.disabled) { onChange(option.value); close(true); } }}
        ref={(node) => { optionRefs.current[index] = node; }} role="option" tabIndex={index === activeIndex ? 0 : -1} type="button">
        <span>{option.label}</span>
        {option.sampleFont && <span className="select-option-font-sample" aria-hidden="true" style={{ fontFamily: option.sampleFont }}>Aa</span>}
        {aboveToolbar && option.value === value && <Check aria-hidden="true" size={14} />}
      </button>)}</div>, document.body)}
  </>;
}

export function EditorFilterMenu({ flat = false, onChange, options, value, palette }) {
  const [open, setOpen] = useState(false); const [position, setPosition] = useState(null); const triggerRef = useRef(null); const menuRef = useRef(null);
  const { restoreFocus, cancelFocusReturn } = useDeferredFocusReturn();
  const active = value !== 'all'; const selected = options.find((option) => option.value === value)?.label || 'All';
  const close = useCallback((focus = false) => {
    cancelFocusReturn(); setOpen(false);
    if (focus) restoreFocus(triggerRef.current);
  }, [cancelFocusReturn, restoreFocus]);
  const leave = event => { if (!triggerRef.current?.contains(event.relatedTarget) && !menuRef.current?.contains(event.relatedTarget)) close(); };
  const keyDown = event => { if (open && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); } };
  const locate = () => {
    const rect = triggerRef.current?.getBoundingClientRect(); if (!rect) return;
    const width = Math.min(252, innerWidth - 24), above = rect.top - 18, below = innerHeight - rect.bottom - 18;
    const upward = above >= below;
    setPosition({ ...(upward ? { bottom: innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }),
      left: Math.max(12, Math.min(rect.right - width, innerWidth - width - 12)), width,
      maxHeight: Math.max(0, Math.min(360, upward ? above : below)) });
  };
  const show = () => { cancelFocusReturn(); locate(); setOpen(true); };
  useLayoutEffect(() => { if (open) menuRef.current?.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true }); }, [open]);
  useLayoutEffect(() => { if (open) menuRef.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest' }); }, [open, position?.maxHeight]);
  useEffect(() => { if (!open) return undefined; addEventListener('resize', locate); return () => removeEventListener('resize', locate); }, [open]);
  useEffect(() => { if (!open) return undefined; const dismiss = (event) => { if (!triggerRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) close(); }; addEventListener('pointerdown', dismiss, true); return () => removeEventListener('pointerdown', dismiss, true); }, [open, close]);
  return <><button aria-expanded={open} aria-haspopup="dialog" aria-label={`Filters: ${selected}`} className="studio__rail-select" data-active={active || undefined} onBlur={leave} onClick={() => open ? close() : show()} onKeyDown={keyDown} ref={triggerRef} type="button"><span>{active ? selected : 'Filters'}</span><ChevronDown className="editor-select-chevron" size={12} aria-hidden="true" /></button>
    {open && position && createPortal(<div aria-label="Filters" className="studio__filter-popover" data-workflow-menu={flat || undefined} data-workflow-material={flat ? "tactile" : undefined} data-workflow-finish={flat ? "flat" : undefined} data-workflow-palette={palette} data-menu-surface data-studio-overlay tabIndex={-1} onBlur={leave} onKeyDown={keyDown} ref={menuRef} role="dialog" style={position}><div className="studio__filter-options" role="radiogroup">{options.map((option) => <button aria-checked={option.value === value} key={option.value} onClick={() => onChange(option.value)} role="radio" type="button"><span>{option.label}</span></button>)}</div></div>, document.body)}
  </>;
}
