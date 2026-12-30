// Run setup once as the owner. Never share this project or the printed key.
function setup() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('folder')) {
    props.setProperty('folder', DriveApp.createFolder('Live Green Backups').getId());
  }
  if (!props.getProperty('key')) rotateKey();
  else console.log('Upload key: ' + props.getProperty('key'));
}

// Run manually if the key may have leaked. Then reconnect the app.
function rotateKey() {
  const key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').toLowerCase();
  PropertiesService.getScriptProperties().setProperty('key', key);
  console.log('Upload key: ' + key);
}

function doPost(e) {
  const reply = text => ContentService.createTextOutput(text);
  try {
    const body = e.postData.contents;
    const props = PropertiesService.getScriptProperties();
    if (body.length > 33554534 || body[64] !== '\n' || body[101] !== '\n' ||
        body.slice(0,64) !== props.getProperty('key')) return reply('Denied');
    const id = body.slice(65,101);
    const encoded = body.slice(102);
    if (!/^[0-9a-f-]{36}$/.test(id) || !encoded.startsWith('TElWRUdSRUVO') ||
        encoded.length < 72) return reply('Invalid');
    const folder = DriveApp.getFolderById(props.getProperty('folder'));
    const suffix = '.livegreen';
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(15000)) return reply('Busy');
    try {
      const previous = folder.searchFiles("title contains '" + id + "' and trashed = false");
      let file;
      while (previous.hasNext()) {
        const candidate = previous.next();
        if (candidate.getName().startsWith(id + '_LiveGreen_')) { file = candidate; break; }
      }
      if (!file) {
        const name = id + '_LiveGreen_' + Utilities.formatDate(new Date(),'UTC','yyyyMMdd_HHmmss') + suffix;
        file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(encoded),'application/octet-stream',name));
      }
      const saved = Utilities.base64Encode(file.getBlob().getBytes());
      if (saved !== encoded) return reply('Verification failed');
      const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,saved,Utilities.Charset.UTF_8);
      return reply(id + ':' + Utilities.base64Encode(digest));
    } finally { lock.releaseLock(); }
  } catch (_) { return reply('Upload failed'); }
}

