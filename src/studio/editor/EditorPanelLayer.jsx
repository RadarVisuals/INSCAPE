import { cloneElement, lazy, Suspense } from 'react';
import StudioWindow from '../StudioWindow.jsx';
import EditorSettings from './EditorSettings.jsx';
import HelpWindow from '../../app/support/HelpWindow.jsx';

const EditorActivity = lazy(() => import('./EditorActivity.jsx'));

function PanelPresence({ children, id, panels }) {
  const state = panels.presence[id];
  return (
    <div
      aria-hidden={!state.present || undefined}
      className="studio__panel-presence"
      data-panel-phase={state.phase}
      data-studio-panel={id}
      onTransitionEnd={event => {
        if (event.propertyName === 'opacity') panels.completePanelTransition(id);
      }}
    >
      {children}
    </div>
  );
}

export default function EditorPanelLayer({
  activity,
  onClose,
  panels,
  spacePreferences,
  onSpacePreferencesChange,
  backupControls,
  canvasGuides = true,
  profileAddress,
}) {
  const show = id => panels.presence[id];
  return (
    <>
      {show('activity').present && (
        <PanelPresence id="activity" panels={panels}>
          <Suspense fallback={null}>
            <EditorActivity
              activity={activity}
              onClose={onClose}
              phase={show('activity').phase}
            />
          </Suspense>
        </PanelPresence>
      )}
      {show('backup').present && (
        <PanelPresence id="backup" panels={panels}>
          <StudioWindow
            title="Backup"
            role="dialog"
            onClose={onClose}
            inert={show('backup').phase === 'closing' ? '' : undefined}
          >
            <div className="studio-window-body">
              {backupControls &&
                cloneElement(backupControls, { disabled: show('backup').phase === 'closing' })}
            </div>
          </StudioWindow>
        </PanelPresence>
      )}
      {show('settings').present && (
        <PanelPresence id="settings" panels={panels}>
          <EditorSettings
            canvasGuides={canvasGuides}
            onClose={onClose}
            onSpacePreferencesChange={onSpacePreferencesChange}
            phase={show('settings').phase}
            spacePreferences={spacePreferences}
          />
        </PanelPresence>
      )}
      {show('help').present && (
        <PanelPresence id="help" panels={panels}>
          <HelpWindow onClose={onClose} phase={show('help').phase} profileAddress={profileAddress} />
        </PanelPresence>
      )}
    </>
  );
}
