import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isValidCode, isYoutubeUrl, lfconnectUrlFor, resolveLfconnectVideo } from '../machine-video.js';

describe('api/machine-video', () => {
  it('validates machine codes and builds canonical lfconnect URLs', () => {
    assert.equal(isValidCode('hssp'), true);
    assert.equal(isValidCode('ishaa'), true);
    assert.equal(isValidCode('a'), false);
    assert.equal(isValidCode('bad-code'), false);
    assert.equal(lfconnectUrlFor('HSSP'), 'https://lfconnect.com/q?t=s&m=hssp');
  });

  it('validates YouTube video URLs', () => {
    assert.equal(isYoutubeUrl('https://www.youtube.com/watch?v=MjVDrYPD7Rs'), true);
    assert.equal(isYoutubeUrl('https://youtu.be/7nazTC6EshM?t=48'), true);
    assert.equal(isYoutubeUrl('https://example.com/watch?v=MjVDrYPD7Rs'), false);
  });

  it('follows lfconnect -> prod-qmobileapp -> YouTube redirects safely', async () => {
    const calls = [];
    const mockFetch = async url => {
      calls.push(url);
      if (url === 'https://lfconnect.com/q?t=s&m=hssp') {
        return { status: 301, headers: new Headers({ location: 'https://prod-qmobileapp.lfconnect.com/q?t=s&m=hssp' }) };
      }
      if (url === 'https://prod-qmobileapp.lfconnect.com/q?t=s&m=hssp') {
        return { status: 307, headers: new Headers({ location: 'https://www.youtube.com/watch?v=MjVDrYPD7Rs' }) };
      }
      throw new Error('unexpected url ' + url);
    };
    const out = await resolveLfconnectVideo('HSSP', { fetchImpl: mockFetch });
    assert.deepEqual(out, {
      code: 'hssp',
      qrUrl: 'https://lfconnect.com/q?t=s&m=hssp',
      videoUrl: 'https://www.youtube.com/watch?v=MjVDrYPD7Rs',
    });
    assert.equal(calls.length, 2);
  });

  it('blocks redirects to untrusted hosts', async () => {
    const mockFetch = async () => ({
      status: 302,
      headers: new Headers({ location: 'http://127.0.0.1:8080/internal' }),
    });
    const out = await resolveLfconnectVideo('hssp', { fetchImpl: mockFetch });
    assert.equal(out.videoUrl, null);
  });
});
