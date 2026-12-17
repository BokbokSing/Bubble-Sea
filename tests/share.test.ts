import {describe,expect,it} from 'vitest';
import {buildPhotoNote,publicToolUrl,SHARE_AUTHOR} from '../src/share';

describe('screen-photo sharing',()=>{
  it('sends just the captured screen and author credit using documented fields',()=>{
    for(const kind of ['sea','shelf'] as const){
      const data='data:image/png;base64,screen-photo',note=buildPhotoNote(data,kind,'');
      expect(note.mediaInfo.image_resources).toEqual([{url:data}]);
      expect(note.content).toContain(SHARE_AUTHOR);
      expect(note.content).not.toMatch(/图纸|第二张|localhost|小工具入口/);
      expect([...note.title].length).toBeLessThanOrEqual(20);
      expect(Object.keys(note).sort()).toEqual(['content','mediaInfo','pageType','title']);
    }
  });
  it('accepts only a real public XHS URL as optional note text, never an invented attachment',()=>{
    const entry='https://www.xiaohongshu.com/explore/published-entry';
    expect(buildPhotoNote('photo','sea',entry).content).toContain(`小工具入口：${entry}`);
    for(const value of ['',undefined,'http://localhost:4174','https://localhost:4174','https://xiaohongshu.com.example.org/a','javascript:alert(1)','https://user:password@xiaohongshu.com/a'])expect(publicToolUrl(value)).toBe('');
    expect(publicToolUrl(' https://xhslink.com/a/entry ')).toBe('https://xhslink.com/a/entry');
  });
});
