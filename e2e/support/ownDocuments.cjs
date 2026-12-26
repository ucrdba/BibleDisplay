// Loaded into the app before it starts: gives each test its own Documents folder, so recordings the developer has
// downloaded to the real one are neither found nor touched.
const { join } = require('node:path')
const { app } = require('electron')

app.setPath('documents', join(app.getPath('userData'), 'documents'))
