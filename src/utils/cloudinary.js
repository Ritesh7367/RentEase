
import { v2 as cloudinary } from "cloudinary";
import fs from "node:fs/promises";
import { fileTypeFromFile } from "file-type";
import { ApiError } from "./apierror.js";

const configureCloudinary = () => {

    cloudinary.config({
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
        api_key: process.env.CLOUDINARY_API_KEY,
        api_secret: process.env.CLOUDINARY_API_SECRET
    });
};

const uploadOnCloudinary = async (
    localPath,
    folder = "rentease/avatars"
) => {

    if (!localPath) {
        return null;
    }

    try {

        const type = await fileTypeFromFile(localPath);

        const allowed = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!type || !allowed.includes(type.mime)) {
            throw new ApiError(400, "Invalid image content");
        }

        configureCloudinary();

        const result = await cloudinary.uploader.upload(
            localPath,
            {
                resource_type: "image",
                folder,
                unique_filename: true,
                overwrite: false
            }
        );

        return result;

    } catch (error) {

        if (error instanceof ApiError) {
            throw error;
        }

        console.error("Cloudinary upload failed");

        throw new ApiError(502, "Image upload failed");

    } finally {

        await fs.unlink(localPath).catch(() => {});
    }
};

const deleteFromCloudinary = async (publicId) => {

    if (!publicId) {
        return null;
    }

    configureCloudinary();

    return await cloudinary.uploader.destroy(
        publicId,
        {
            resource_type: "image",
            invalidate: true
        }
    );
};

export {
    uploadOnCloudinary,
    deleteFromCloudinary
};

// import { v2 as cloudinary } from 'cloudinary';
// import fs from "fs";
// import dotenv from 'dotenv';

// dotenv.config();

// // 1. Configure with your API keys
// cloudinary.config({
//   cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
//   api_key: process.env.CLOUDINARY_API_KEY,
//   api_secret: process.env.CLOUDINARY_API_SECRET,
// });

// // 2. Upload an image (from a local path or URL)
// const uploadOnCloudinary = async (localFilePath) => {
//     try {
//         if (!localFilePath) return null
//         //upload the file on cloudinary
//         const response = await cloudinary.uploader.upload(localFilePath, {
//             resource_type: "auto"
//         })
//         // file has been uploaded successfull
//         console.log("file is uploaded on cloudinary ", response.url);
//         fs.unlinkSync(localFilePath)
//         return response;

//     } catch (error) {
//         fs.unlinkSync(localFilePath) // remove the locally saved temporary file as the upload operation got failed
//         return null;
//     }
// }



// export {uploadOnCloudinary}
