import { useEffect, useState } from 'react';
import {
  applyAppearance,
  readAppearanceChoice,
  saveAppearanceChoice,
  type AppearanceChoice,
} from '@/shared/ui/appearance';
import i18n, {
  saveLanguageChoice,
  type AppLanguage,
  type TranslationKey,
  tr,
} from '@/shared/i18n';
import { Card } from '@/shared/ui/primitives';

const appearanceChoices: [AppearanceChoice, TranslationKey][] = [
  ['light', 'settings:light'],
  ['dark', 'common:dark'],
  ['system', 'settings:deviceAppearance'],
];

export function AppearanceLanguageSection() {
  const [appearance, setAppearance] = useState(readAppearanceChoice);
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
  );
  const [appearanceNotice, setAppearanceNotice] = useState('');

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const update = (event: MediaQueryListEvent) => {
      setSystemDark(event.matches);
      if (readAppearanceChoice() === 'system') applyAppearance('system');
    };
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  function chooseAppearance(choice: AppearanceChoice) {
    const persisted = saveAppearanceChoice(choice);
    setAppearance(choice);
    setAppearanceNotice(
      persisted
        ? choice === 'system'
          ? 'notifications:appearanceFollowingDevice'
          : choice === 'dark'
            ? 'notifications:darkModeSaved'
            : 'notifications:lightModeSaved'
        : 'notifications:appearanceSaveFailed',
    );
  }

  return (
    <Card id="appearance-settings" className="appearance-settings">
      <p className="eyebrow">{tr('notifications:browser')}</p>
      <h2>{tr('settings:appearance')}</h2>
      <p className="muted">{tr('settings:chooseDarkMode')}</p>
      <fieldset className="appearance-choice">
        <legend>{tr('settings:colorMode')}</legend>
        <div className="appearance-options">
          {appearanceChoices.map(([choice, label]) => (
            <label className="appearance-option" key={choice}>
              <input
                type="radio"
                name="appearance"
                value={choice}
                checked={appearance === choice}
                onChange={() => chooseAppearance(choice)}
              />
              <span>{tr(label)}</span>
            </label>
          ))}
        </div>
        {appearance === 'system' && (
          <small className="muted">
            {tr('settings:followingDeviceAppearance', {
              mode: tr(systemDark ? 'common:dark' : 'settings:light'),
            })}
          </small>
        )}
      </fieldset>
      {appearanceNotice && (
        <p className="muted" role="status">
          {tr(appearanceNotice as Parameters<typeof tr>[0])}
        </p>
      )}
      <label>
        {tr('settings:language')}
        <select
          value={i18n.resolvedLanguage === 'vi' ? 'vi' : 'en'}
          onChange={(event) =>
            saveLanguageChoice(event.target.value as AppLanguage)
          }
        >
          <option value="en">{tr('settings:english')}</option>
          <option value="vi">{tr('settings:vietnamese')}</option>
        </select>
      </label>
    </Card>
  );
}
