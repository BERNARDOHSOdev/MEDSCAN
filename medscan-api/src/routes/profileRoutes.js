const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const { getProfile, updateProfile, updateBody, createRelative, updateRelative, deleteRelative } = require("../controllers/profileController");

const router = express.Router();

router.get("/", authMiddleware, getProfile);
router.put("/", authMiddleware, updateProfile);
router.put("/body", authMiddleware, updateBody);
router.post("/relatives", authMiddleware, createRelative);
router.put("/relatives/:id", authMiddleware, updateRelative);
router.delete("/relatives/:id", authMiddleware, deleteRelative);

module.exports = router;
