import { createHash } from 'node:crypto';
import { isAbsolute, relative, sep } from 'node:path';
import type { Finding, TestIdentity } from './types.js';

export function testIdentityId(
  relativeFilePath: string,
  registrationOffset: number,
): string {
  return createHash('sha256')
    .update(relativeFilePath + '\0' + registrationOffset)
    .digest('hex');
}

export function isIdentityRelativePath(path: unknown): path is string {
  return (
    typeof path === 'string' &&
    path.length > 0 &&
    !/[\\\0]/u.test(path) &&
    !/^[A-Za-z]:/u.test(path) &&
    path
      .split('/')
      .every((part) => part !== '' && part !== '.' && part !== '..')
  );
}

export function identityPath(root: string, file: string): string | undefined {
  const path = relative(root, file);
  if (!path || isAbsolute(path) || path === '..' || path.startsWith('..' + sep))
    return undefined;
  const portable = path.split(sep).join('/');
  return isIdentityRelativePath(portable) ? portable : undefined;
}

export function testIdentity(
  relativeFilePath: string,
  registrationOffset: number,
  callbackOffset: number,
): TestIdentity {
  return {
    testId: testIdentityId(relativeFilePath, registrationOffset),
    relativeFilePath,
    registrationOffset,
    callbackOffset,
  };
}

export function findingAssociationKey(finding: Finding): string {
  return JSON.stringify([
    finding.testId,
    finding.ruleId,
    finding.classification,
    finding.severity,
    finding.confidence,
    finding.filePath,
    finding.evidenceOffset,
  ]);
}
