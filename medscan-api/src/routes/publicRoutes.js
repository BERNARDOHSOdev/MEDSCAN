// Routes that work without login: the emergency card and links shared with a
// health professional. Both are rate limited per client to slow down guessing.
const router = require("express").Router();
const createRateLimit = require("../middleware/authRateLimit");
const share = require("../controllers/shareController");
const emergency = require("../controllers/emergencyController");

const limit = createRateLimit({ limit: 60, windowMs: 15 * 60 * 1000, store: createRateLimit.createMongoStore(() => require("mongoose").connection.db.collection("public_rate_limits")) });
// Thumbnails and pages of shared exams: one record can load dozens of them.
const fileLimit = createRateLimit({ limit: 400, windowMs: 15 * 60 * 1000, store: createRateLimit.createMongoStore(() => require("mongoose").connection.db.collection("public_file_rate_limits")) });

router.get("/emergency/:publicId", limit, emergency.publicCard);
router.get("/share/:token", limit, share.publicPreview);
router.post("/share/:token/open", limit, share.publicOpen);
router.get("/share/:token/files/:id/:part", fileLimit, share.publicFile);

module.exports = router;
