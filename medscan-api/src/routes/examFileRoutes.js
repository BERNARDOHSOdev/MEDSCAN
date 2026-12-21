const router = require("express").Router();
const multer = require("multer");
const auth = require("../middleware/authMiddleware");
const controller = require("../controllers/examFileController");
const { MAX_FILE_BYTES, MAX_UPLOAD_BYTES, MAX_PHOTOS } = require("../services/examFiles");

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_BYTES, files: MAX_PHOTOS + 1, fields: 20, fieldSize: 2000 } })
  .fields([{ name: "files", maxCount: MAX_PHOTOS }, { name: "thumb", maxCount: 1 }]);

// Files are held in memory until they reach the private storage, so the whole
// request needs a declared, bounded size.
function boundedUpload(req, res, next) {
  const length = Number(req.headers["content-length"]);
  if (!Number.isFinite(length) || length > MAX_UPLOAD_BYTES) return res.status(413).json({ message: "Arquivo grande demais. O limite é de 10 MB por arquivo e 25 MB por exame." });
  return upload(req, res, error => {
    if (!error) return next();
    if (error.code === "LIMIT_FILE_SIZE") return res.status(413).json({ message: "Arquivo grande demais. O limite é de 10 MB por arquivo." });
    if (error.name === "MulterError") return res.status(400).json({ message: `Envie um PDF ou até ${MAX_PHOTOS} fotos por exame.` });
    return next(error);
  });
}

router.use(auth);
router.get("/", controller.list);
router.post("/", boundedUpload, controller.create);
router.get("/export", controller.exportZip);
router.patch("/:id", controller.update);
router.delete("/:id", controller.remove);
router.get("/:id/content/:part", controller.content);
module.exports = router;
