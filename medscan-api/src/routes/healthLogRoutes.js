const router = require("express").Router();
const auth = require("../middleware/authMiddleware");
const controller = require("../controllers/healthLogController");
router.use(auth);
router.get("/:kind", controller.list);
router.post("/:kind", controller.save);
router.patch("/:kind/:id", controller.save);
router.delete("/:kind/:id", controller.remove);
module.exports = router;
