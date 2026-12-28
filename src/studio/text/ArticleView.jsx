import { assetPictureUrl, useLivePicture, useMissingPicture } from '../../artwork/livePictures.js';
import { createElement, useEffect, useState } from 'react';
import { assertArticle, articleAlignmentStyle, articleSpacingStyle, articleTextStyle, textAppearance, textContentStyle, textTitleStyle } from './domain/article.js';
import './text.css';

// `unavailable` when the picture cannot be shown now; a later version can be.
export function useArticlePicture(asset) {
  const picture = useLivePicture(assetPictureUrl(asset)), missing = useMissingPicture(picture);
  const { src } = picture;
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => setUnavailable(false), [src]);
  return { src, unavailable: unavailable || missing, onError: () => setUnavailable(true) };
}

export function ArticleArtwork({ attrs }) {
  const { asset, alt, caption } = attrs;
  const { src, unavailable, onError } = useArticlePicture(asset);
  return <figure>{unavailable ? <p role="status">Artwork unavailable.</p>
    : <img src={src || undefined} alt={alt} loading="lazy" onError={onError} />}
    {caption && <figcaption>{caption}</figcaption>}
    </figure>;
}

const TAGS = { doc: 'div', paragraph: 'p', bulletList: 'ul', orderedList: 'ol', listItem: 'li',
  blockquote: 'blockquote', horizontalRule: 'hr', hardBreak: 'br' };
const MARK_TAGS = { bold: 'strong', italic: 'em', underline: 'u', strike: 's', code: 'code' };

function renderText(node, key) {
  return (node.marks || []).reduce((text, mark, index) => {
    const id = `${key}-m${index}`;
    if (mark.type === 'textStyle') return <span key={id} style={articleTextStyle(mark.attrs)}>{text}</span>;
    if (mark.type === 'link') {
      return <a key={id} href={mark.attrs.href} target="_blank" rel="noopener noreferrer">{text}</a>;
    }
    return createElement(MARK_TAGS[mark.type], { key: id }, text);
  }, node.text);
}

// `own` holds a place's own way to show some kinds of block.
export function renderNode(node, key, own = {}) {
  if (own[node.type]) return own[node.type](node, key);
  if (node.type === 'text') return renderText(node, key);
  if (node.type === 'artwork') return <ArticleArtwork key={key} attrs={node.attrs} />;
  // Only Writing has pages; a text in a scape runs on.
  if (node.type === 'pageBreak') return null;
  const tag = node.type === 'heading' ? `h${node.attrs?.level}` : TAGS[node.type];
  const props = { key };
  if (node.type === 'doc') props.className = 'text-document-body';
  if (['paragraph', 'heading'].includes(node.type)) {
    props.style = { ...articleAlignmentStyle(node.attrs?.textAlign), ...articleSpacingStyle(node.attrs) };
  }
  if (node.type === 'orderedList') props.start = node.attrs?.start;
  if (['hardBreak', 'horizontalRule'].includes(node.type)) return createElement(tag, props);
  const children = node.content?.length
    ? node.content.map((child, index) => renderNode(child, `${key}-${index}`, own))
    : <br />;
  return createElement(tag, props, children);
}

export default function ArticleView({ article, containerOwned = false }) {
  try { assertArticle(article); } catch (e) { return <p role="alert">{e.message}</p>; }
  const appearance = textAppearance(article);
  return <article className={`text-document${appearance.compact ? ' text-document--compact' : ''}`}
    style={textContentStyle(article, { containerOwned })}>
    {article.title && <h1 className="text-document-title" style={textTitleStyle(article)}>{article.title}</h1>}
    {renderNode(article.content, 'article')}
  </article>;
}
