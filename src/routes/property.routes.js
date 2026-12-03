
import { Router } from "express";
import { addProperty,getAllProperties,getSingleProperty,getMyProperties,updateProperty,deleteProperty,getNearbyProperties} from "../controllers/property.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/role.middleware.js";
import { upload } from "../middlewares/multer.middleware.js";

const router = Router();

//public routes

router.route("/").get(getAllProperties);

router.route("/nearby").get(
    getNearbyProperties
);
//secured routes


router.route("/my-properties").get(
    verifyJWT,
    authorizeRoles("owner"),
    getMyProperties
);

router.route("/add").post(
    verifyJWT,
    authorizeRoles("owner"),
    upload.array("images", 8),
    addProperty
);


router.route("/:propertyId")
.get(
    getSingleProperty
)
.patch(
    verifyJWT,
    authorizeRoles("owner"),
    upload.array("images", 8),
    updateProperty
).delete(
        verifyJWT,
        authorizeRoles("owner"),
        deleteProperty
    );




export default router;
