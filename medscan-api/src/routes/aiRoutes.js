const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const { upload, validateUploadedFile } = require("../middleware/uploadMiddleware");
const { analyze, getConsent, setConsent } = require("../controllers/aiController");

const router = express.Router();

router.post("/analyze", authMiddleware, upload.single("image"), validateUploadedFile, analyze);

router.get("/consent", authMiddleware, getConsent);
router.post("/consent", authMiddleware, setConsent);
router.delete("/consent", authMiddleware, setConsent);

module.exports = router;
