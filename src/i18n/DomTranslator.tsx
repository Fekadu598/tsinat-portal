import React, { useEffect, useRef } from 'react';
import { useI18n } from './I18nContext';
import { translateText } from './translate';

const TRANSLATED_ATTRS = [
  'placeholder',
  'title',
  'aria-label',
  'aria-description',
  'alt',
] as const;

type AttrName = (typeof TRANSLATED_ATTRS)[number];
const ORIGINAL_ATTR = (attr: AttrName) => `data-i18n-original-${attr}`;

const IGNORED = 'script, style, code, pre, [data-i18n-no="true"]';

function shouldSkipText(element: Element | null): boolean {
  return Boolean(element?.closest(`${IGNORED}, input, textarea`));
}

function shouldSkipAttr(element: Element | null): boolean {
  return Boolean(element?.closest(IGNORED));
}

/**
 * Applies the active language to every rendered text node and UI attribute.
 * This keeps legacy and dynamically mounted components fully trilingual
 * without duplicating translation calls throughout the component tree.
 */
export const DomTranslator: React.FC = () => {
  const { language } = useI18n();
  const textOriginalsRef = useRef(new WeakMap<Text, string>());
  const attrOriginalsRef = useRef(new WeakMap<Element, Map<AttrName, string>>());

  useEffect(() => {
    let applying = false;
    const textOriginals = textOriginalsRef.current;
    const attrOriginals = attrOriginalsRef.current;

    const applyText = (node: Text, original?: string) => {
      if (!node.nodeValue || !node.nodeValue.trim()) return;
      if (shouldSkipText(node.parentElement)) return;

      const source = original ?? node.nodeValue;
      textOriginals.set(node, source);
      const translated = translateText(source, language);
      if (translated === node.nodeValue) return;

      applying = true;
      node.nodeValue = translated;
      applying = false;
    };

    const applyAttr = (element: Element, attr: AttrName, original?: string) => {
      if (shouldSkipAttr(element)) return;
      const current = element.getAttribute(attr);
      if (!current) return;

      const store = attrOriginals.get(element) ?? new Map<AttrName, string>();
      attrOriginals.set(element, store);
      const source = original ?? store.get(attr) ?? current;
      store.set(attr, source);

      element.setAttribute(ORIGINAL_ATTR(attr), source);
      const translated = translateText(source, language);
      if (translated !== current) {
        applying = true;
        element.setAttribute(attr, translated);
        applying = false;
      }
    };

    const scan = (root: Node) => {
      const walker = document.createTreeWalker(
        root,
        NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT
      );
      const elements: Element[] = [];
      const texts: Text[] = [];

      let node: Node | null = walker.currentNode;
      while (node) {
        if (node.nodeType === Node.TEXT_NODE) texts.push(node as Text);
        else if (node.nodeType === Node.ELEMENT_NODE) elements.push(node as Element);
        node = walker.nextNode();
      }

      texts.forEach((text) =>
        applyText(text, textOriginals.get(text))
      );
      elements.forEach((element) =>
        TRANSLATED_ATTRS.forEach((attr) =>
          applyAttr(element, attr, attrOriginals.get(element)?.get(attr))
        )
      );
    };

    const applyAll = () => {
      scan(document.body);
    };

    const handleMutations = (records: MutationRecord[]) => {
      if (applying) return;
      for (const record of records) {
        if (record.type === 'childList') {
          record.addedNodes.forEach((added) => scan(added));
        } else if (record.type === 'characterData' && record.target.nodeType === Node.TEXT_NODE) {
          const node = record.target as Text;
          const known = textOriginals.get(node);
          const current = node.nodeValue ?? '';
          // React re-rendered this text with a fresh source value.
          const source =
            known !== undefined && current === translateText(known, language)
              ? known
              : current;
          applyText(node, source);
        } else if (record.type === 'attributes' && record.target.nodeType === Node.ELEMENT_NODE) {
          const element = record.target as Element;
          const attr = record.attributeName as AttrName | null;
          if (!attr || !TRANSLATED_ATTRS.includes(attr)) continue;
          const originalAttr = element.getAttribute(ORIGINAL_ATTR(attr));
          const current = element.getAttribute(attr);
          applyAttr(element, attr, originalAttr ?? current ?? undefined);
        }
      }
    };

    const observer = new MutationObserver(handleMutations);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TRANSLATED_ATTRS],
    });

    applyAll();

    return () => observer.disconnect();
  }, [language]);

  return null;
};
