/**
 * 收下墨墨學堂傳來的每日 PDF，存進你自己的 Google 雲端硬碟。
 * 設定步驟寫在 README 的「每天自動存到 Google 雲端硬碟」。
 */
const FOLDER = 'Kanji'; // 「我的雲端硬碟」最外層的資料夾名稱，沒有就自動建立
const NAME = /^練習簿_\d{4}-\d{2}-\d{2}\.pdf$/;

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (!body.ping) save(body.name, body.data);
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err) });
  }
}

function save(name, data) {
  if (!NAME.test(name)) throw new Error('檔名不對');
  const bytes = Utilities.base64Decode(data);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const folder = getFolder();
    const old = [];
    for (const it = folder.getFilesByName(name); it.hasNext();) old.push(it.next());
    folder.createFile(Utilities.newBlob(bytes, 'application/pdf', name));
    // 新檔存好之後，才把同一天的舊檔移到垃圾桶
    old.forEach((file) => file.setTrashed(true));
  } finally {
    lock.releaseLock();
  }
}

function getFolder() {
  const root = DriveApp.getRootFolder();
  const found = root.getFoldersByName(FOLDER);
  return found.hasNext() ? found.next() : root.createFolder(FOLDER);
}

function reply(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

/** 在編輯器裡執行一次這個函式，就會跳出授權畫面，並建立資料夾。 */
function setup() {
  Logger.log('資料夾：' + getFolder().getUrl());
}
