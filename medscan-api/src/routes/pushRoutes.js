const router = require("express").Router();
const auth = require("../middleware/authMiddleware");
const push = require("../controllers/pushController");

router.get("/config", push.config);
router.post("/action", push.action);
router.get("/settings", auth, push.getSettings);
router.put("/settings", auth, push.saveSettings);
router.post("/subscribe", auth, push.subscribe);
router.post("/unsubscribe", auth, push.unsubscribe);
router.post("/test", auth, push.sendTest);

module.exports = router;
