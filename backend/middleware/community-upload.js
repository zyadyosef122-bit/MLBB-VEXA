const multer = require('multer');

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 2 * 1024 * 1024,
        files: 1
    },
    fileFilter(req, file, callback) {
        const allowed = [
            'image/jpeg',
            'image/png',
            'image/webp'
        ];

        if (!allowed.includes(file.mimetype)) {
            return callback(new Error('INVALID_IMAGE_TYPE'));
        }

        callback(null, true);
    }
});

function uploadCommunityImage(req, res, next) {
    upload.single('image')(req, res, error => {
        if (!error) return next();

        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                success: false,
                error: 'IMAGE_TOO_LARGE'
            });
        }

        return res.status(400).json({
            success: false,
            error: error.message || 'IMAGE_UPLOAD_FAILED'
        });
    });
}

module.exports = uploadCommunityImage;
