import {afterEach,describe,expect,it,vi} from 'vitest';
import {downloadImage,savePatternImage,savePhotoImage} from '../src/platform';

afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
const data='data:image/png;base64,AA==';
function browser(edition='xhs',dev=true){
  vi.stubEnv('VITE_EDITION',edition);vi.stubEnv('DEV',dev);vi.stubGlobal('window',{});
  const link={href:'',download:'',click:vi.fn(),remove:vi.fn()};
  const append=vi.fn();vi.stubGlobal('document',{createElement:vi.fn(()=>link),body:{append}});
  return {link,append};
}
function native(version?:number){
  const download=browser(),save=vi.fn(async()=>({errMsg:'saveImageToPhotosAlbum:ok'}));
  vi.stubGlobal('window',{xhs:{launchOptions:{miniToolEnv:{buildVersion:version}},miniTool:{saveImageToPhotosAlbum:save}}});
  return {...download,save};
}
describe('sea image saving distinguishes previews from native capabilities',()=>{
  it('downloads charts and photos in an xhs development browser',async()=>{
    const {link}=browser();
    await expect(savePatternImage(data,'图纸.png')).resolves.toBe('图纸已下载。');
    expect(link.download).toBe('图纸.png');expect(link.href).toBe(data);
    await expect(savePhotoImage(data,'海面.png')).resolves.toBe('照片已下载。');
    expect(link.download).toBe('海面.png');expect(link.click).toHaveBeenCalledTimes(2);
  });
  it('keeps ordinary web downloads available in production',async()=>{
    const {link}=browser('web',false);
    await expect(savePatternImage(data,'图纸.png')).resolves.toContain('已下载');
    expect(link.click).toHaveBeenCalledOnce();
  });
  it('never offers browser download in the published xhs bundle without a bridge',async()=>{
    const {link}=browser('xhs',false);
    await expect(savePatternImage(data,'图纸.png')).rejects.toThrow('请在小红书小工具中打开');
    expect(()=>downloadImage(data,'图纸.png')).toThrow();expect(link.click).not.toHaveBeenCalled();
  });
  it('uses the album API in a supported container, including development mode',async()=>{
    const {save,link}=native(9420000);
    await expect(savePhotoImage(data,'海面.png')).resolves.toBe('照片已保存到相册。');
    expect(save).toHaveBeenCalledWith({filePath:data});expect(link.click).not.toHaveBeenCalled();
    expect(()=>downloadImage(data,'海面.png')).toThrow();
  });
  it('only recommends updating when a known version is below the minimum',async()=>{
    const {save,link}=native(9419000);
    await expect(savePatternImage(data,'图纸.png')).rejects.toThrow('9.42');
    expect(save).not.toHaveBeenCalled();expect(link.click).not.toHaveBeenCalled();
  });
  it('reports missing native methods separately from old versions',async()=>{
    const {link}=native(9530000);delete window.xhs!.miniTool!.saveImageToPhotosAlbum;
    await expect(savePhotoImage(data,'海面.png')).rejects.toThrow('相册功能暂未连接');
    expect(link.click).not.toHaveBeenCalled();
  });
  it('reports unknown versions and allows a later successful retry',async()=>{
    const {save,link}=native();
    window.xhs!.miniTool!.getLaunchOptions=async()=>{throw Error('not ready');};
    await expect(savePatternImage(data,'图纸.png')).rejects.toThrow('暂时无法确认');
    expect(save).not.toHaveBeenCalled();expect(link.click).not.toHaveBeenCalled();
    window.xhs!.miniTool!.getLaunchOptions=async()=>({miniToolEnv:{buildVersion:9530000}});
    await expect(savePatternImage(data,'图纸.png')).resolves.toContain('已保存到相册');
  });
  it('propagates cancellation and permission failures without pretending to download',async()=>{
    const {save,link}=native(9530000);
    for(const error of [{errCode:20002,errMsg:'cancel'}, {errMsg:'album permission denied'}]){
      save.mockRejectedValueOnce(error);
      await expect(savePhotoImage(data,'海面.png')).rejects.toEqual(error);
    }
    expect(link.click).not.toHaveBeenCalled();
  });
});
