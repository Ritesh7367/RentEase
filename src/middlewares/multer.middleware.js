
import multer from "multer";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { ApiError } from "../utils/apierror.js";

const tempDir = path.resolve("public/temp");

fs.mkdirSync(tempDir, { recursive: true });

const storage = multer.diskStorage({

    destination: function (req, file, cb) {
        cb(null, tempDir);
    },

    filename: function (req, file, cb) {
        const fname = randomUUID();

        cb(null, fname);
    }
});

const fileFilter = (req, file, cb) => {

    const types = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (!types.includes(file.mimetype)) {
        return cb(
            new ApiError(400, "Only JPG, PNG and WEBP images are allowed")
        );
    }

    cb(null, true);
};

export const upload = multer({
    storage,
    fileFilter,

    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 8,
        fields: 30
    }
});

// import multer from "multer";

// const storage = multer.diskStorage({
//     destination: function (req, file, cb) {
//       cb(null, "./public/temp")
//     },
//     filename: function (req, file, cb) {
      
//       cb(null, file.originalname)
//     }
//   })
  
// export const upload = multer({ 
//     storage, 
// })