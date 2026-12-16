const router = require("express").Router();
const auth = require("../middleware/authMiddleware");
const share = require("../controllers/shareController");
const emergency = require("../controllers/emergencyController");
const consultation = require("../controllers/consultationController");
const privacy = require("../controllers/privacyController");

router.get("/shares", auth, share.list);
router.post("/shares", auth, share.create);
router.post("/shares/:id/revoke", auth, share.revoke);

router.get("/emergency-card", auth, emergency.get);
router.put("/emergency-card", auth, emergency.save);

router.get("/consultation/changes", auth, consultation.changes);

router.get("/privacy/summary", auth, privacy.summary);
router.get("/privacy/export", auth, privacy.exportData);
router.delete("/privacy/data/:category", auth, privacy.deleteCategory);
router.post("/privacy/delete-account", auth, privacy.deleteAccount);

module.exports = router;
