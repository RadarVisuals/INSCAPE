import ArticleView from './ArticleView.jsx';
import TextViewport from './TextViewport.jsx';

// Keep the editor slot mounted while Read/Write changes visibility. A shared
// reading projection must not throw away the author's editor/undo session.
export function TextContentPage({ article, resetKey = null, mode = 'read', defaultOverflow = 'scroll', excerpt, children }) {
  return <div className="text-content-viewport">
    <div className="text-authoring-viewport">
      <TextViewport article={article} resetKey={resetKey} defaultOverflow={defaultOverflow} excerpt={excerpt}
        automaticPadding={!article.appearance?.padding && !article.appearance?.compact} mode={mode}>
        {children}
        {mode === 'read' && <ArticleView article={article} />}
      </TextViewport>
    </div>
  </div>;
}
