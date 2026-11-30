import { useState, useCallback } from 'react';

type ParsedVersion = {
  numbers: [number, number, number];
  prerelease: string[];
};

function parseVersion(version: string): ParsedVersion | undefined {
  const match = version.replace(/^v/i, '').match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/);
  if (!match) return undefined;
  return {
    numbers: [Number(match[1]), Number(match[2]), Number(match[3])],
    prerelease: match[4]?.split('.') ?? [],
  };
}

function isNewerVersion(candidate: string, current: string): boolean {
  const next = parseVersion(candidate);
  const installed = parseVersion(current);
  if (!next || !installed)
    return candidate.localeCompare(current, undefined, { numeric: true }) > 0;

  for (let index = 0; index < 3; index += 1) {
    if (next.numbers[index] !== installed.numbers[index])
      return next.numbers[index] > installed.numbers[index];
  }

  if (!next.prerelease.length) return installed.prerelease.length > 0;
  if (!installed.prerelease.length) return false;

  for (
    let index = 0;
    index < Math.max(next.prerelease.length, installed.prerelease.length);
    index += 1
  ) {
    const nextPart = next.prerelease[index];
    const installedPart = installed.prerelease[index];
    if (nextPart === undefined) return true;
    if (installedPart === undefined) return false;
    if (nextPart === installedPart) continue;

    const nextNumber = Number(nextPart);
    const installedNumber = Number(installedPart);
    const nextIsNumber = Number.isInteger(nextNumber) && String(nextNumber) === nextPart;
    const installedIsNumber =
      Number.isInteger(installedNumber) && String(installedNumber) === installedPart;
    if (nextIsNumber && installedIsNumber) return nextNumber > installedNumber;
    if (nextIsNumber !== installedIsNumber) return nextIsNumber;
    return nextPart > installedPart;
  }

  return false;
}

export function useUpdateCheck() {
  const [updateState, setUpdateState] = useState<
    'idle' | 'checking' | 'up-to-date' | 'update-available' | 'error'
  >('idle');
  const [latestVersion, setLatestVersion] = useState<string>('');
  const currentVersion = (import.meta.env.VITE_APP_VERSION ?? '1.4.1').replace(/^v/i, '');

  const checkForUpdates = useCallback(async () => {
    setUpdateState('checking');
    try {
      const response = await fetch(
        'https://api.github.com/repos/Floria-Apps/Floria-selfhub/releases/latest'
      );
      if (!response.ok) throw new Error('Unable to check for updates');

      const release: unknown = await response.json();
      const tagName =
        typeof release === 'object' && release !== null && 'tag_name' in release
          ? release.tag_name
          : undefined;
      if (typeof tagName !== 'string' || !tagName.trim())
        throw new Error('Release version is missing');

      const latest = tagName.trim().replace(/^v/i, '');
      setLatestVersion(latest);
      setUpdateState(isNewerVersion(latest, currentVersion) ? 'update-available' : 'up-to-date');
    } catch {
      setUpdateState('error');
    }
  }, [currentVersion]);

  return { updateState, latestVersion, checkForUpdates, currentVersion };
}
