import express from "express";

import {
  createITAsset,
  createManufacturer,
  createModel,
  createOperatingSystem,
  createOperatingSystemVersion,
  deleteITAsset,
  deleteManufacturer,
  deleteModel,
  deleteOperatingSystem,
  deleteOperatingSystemVersion,
  getITAssetById,
  getITAssetLookups,
  getUserIssuedAssetByUsername,
  getITAssets,
  resolveDynamicAssetIp,
  updateITAsset,
  updateManufacturer,
  updateModel,
  updateOperatingSystem,
  updateOperatingSystemVersion
} from "../Database/Queries/ITAssets.js";

const router = express.Router();

function getChangedBy(request) {
  return (
    request.session?.user?.username ||
    request.session?.user?.AD_USERNAME ||
    "SYSTEM"
  );
}

function getChangedByUserId(request) {
  return (
    request.session?.user?.id ||
    request.session?.user?.Id ||
    null
  );
}

function sendError(
  response,
  error,
  fallbackMessage
) {
  console.error(
    fallbackMessage,
    error
  );

  if (
    error.number === 2601 ||
    error.number === 2627
  ) {
    return response.status(409).json({
      success: false,
      message:
        "That value already exists."
    });
  }

  return response
    .status(error.statusCode || 500)
    .json({
      success: false,
      message:
        error.message ||
        fallbackMessage,
      usageCount:
        error.usageCount || 0
    });
}

router.get(
  "/assets/lookups",
  async (request, response) => {
    try {
      const data =
        await getITAssetLookups();

      return response.json({
        success: true,
        data
      });
    } catch (error) {
      return sendError(
        response,
        error,
        "Failed to load asset options."
      );
    }
  }
);

router.get(
  "/assets",
  async (request, response) => {
    try {
      const data =
        await getITAssets({
          search:
            request.query.search,

          categoryId:
            request.query.categoryId,

          statusId:
            request.query.statusId
        });

      return response.json({
        success: true,
        data
      });
    } catch (error) {
      return sendError(
        response,
        error,
        "Failed to load assets."
      );
    }
  }
);

router.get(
  "/assets/:assetId",
  async (request, response) => {
    try {
      const asset =
        await getITAssetById(
          request.params.assetId
        );

      if (!asset) {
        return response.status(404).json({
          success: false,
          message:
            "Asset not found."
        });
      }

      return response.json({
        success: true,
        data: asset
      });
    } catch (error) {
      return sendError(
        response,
        error,
        "Failed to load the asset."
      );
    }
  }
);
router.get("/assets/user-assets/:username", async (req,res)=> {
  try {
    const username = req.params.username;
    console.log(username)
    const userAsset = await getUserIssuedAssetByUsername(username);
    
    return res.json({
      success: true,
      message: "User issued assets retrieved successfully.",
      data: userAsset
   

    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to retrieve user issued assets.",
      error: error.message
    });
  }
})
router.get(
  "/assets/:assetId/resolve-ip",
  async (request, response) => {
    try {
      const result =
        await resolveDynamicAssetIp(
          request.params.assetId
        );

      return response.json({
        success: true,
        ...result
      });
    } catch (error) {
      return sendError(
        response,
        error,
        "Failed to resolve the asset name."
      );
    }
  }
);

router.post(
  "/assets",
  async (request, response) => {
    try {
      const asset =
        await createITAsset({
          asset: request.body,
          changedBy:
            getChangedBy(request),
          changedByUserId:
            getChangedByUserId(request)
        });

      return response
        .status(201)
        .json({
          success: true,
          message:
            "Asset created successfully.",
          data: asset
        });
    } catch (error) {
      return sendError(
        response,
        error,
        "Failed to create the asset."
      );
    }
  }
);

router.put(
  "/assets/:assetId",
  async (request, response) => {
    try {
      const asset =
        await updateITAsset({
          assetId:
            request.params.assetId,
          asset:
            request.body,
          changedBy:
            getChangedBy(request),
          changedByUserId:
            getChangedByUserId(request)
        });

      return response.json({
        success: true,
        message:
          "Asset updated successfully.",
        data: asset
      });
    } catch (error) {
      return sendError(
        response,
        error,
        "Failed to update the asset."
      );
    }
  }
);

router.delete(
  "/assets/:assetId",
  async (request, response) => {
    try {
      await deleteITAsset({
        assetId:
          request.params.assetId,
        changedBy:
          getChangedBy(request),
        changedByUserId:
          getChangedByUserId(request)
      });

      return response.json({
        success: true,
        message:
          "Asset deleted successfully."
      });
    } catch (error) {
      return sendError(
        response,
        error,
        "Failed to delete the asset."
      );
    }
  }
);

router.post(
  "/assets/lookups/manufacturers",
  async (request, response) => {
    try {
      if (!request.body.name?.trim()) {
        return response
          .status(400)
          .json({
            success: false,
            message:
              "Manufacturer name is required."
          });
      }

      const data =
        await createManufacturer({
          name:
            request.body.name,
          changedByUserId:
            getChangedByUserId(request)
        });

      return response
        .status(201)
        .json({
          success: true,
          data
        });
    } catch (error) {
      return sendError(
        response,
        error,
        "Failed to create the manufacturer."
      );
    }
  }
);

router.post(
  "/assets/lookups/models",
  async (request, response) => {
    try {
      if (
        !request.body.manufacturerId ||
        !request.body.name?.trim()
      ) {
        return response
          .status(400)
          .json({
            success: false,
            message:
              "Manufacturer and model name are required."
          });
      }

      const data =
        await createModel({
          manufacturerId:
            request.body.manufacturerId,
          name:
            request.body.name,
          changedByUserId:
            getChangedByUserId(request)
        });

      return response
        .status(201)
        .json({
          success: true,
          data
        });
    } catch (error) {
      return sendError(
        response,
        error,
        "Failed to create the model."
      );
    }
  }
);

router.post(
  "/assets/lookups/operating-systems",
  async (request, response) => {
    try {
      if (!request.body.name?.trim()) {
        return response
          .status(400)
          .json({
            success: false,
            message:
              "Operating system name is required."
          });
      }

      const data =
        await createOperatingSystem({
          name:
            request.body.name,
          platform:
            request.body.platform,
          changedByUserId:
            getChangedByUserId(request)
        });

      return response
        .status(201)
        .json({
          success: true,
          data
        });
    } catch (error) {
      return sendError(
        response,
        error,
        "Failed to create the operating system."
      );
    }
  }
);

router.post(
  "/assets/lookups/operating-system-versions",
  async (request, response) => {
    try {
      if (
        !request.body.operatingSystemId ||
        !request.body.versionName?.trim()
      ) {
        return response
          .status(400)
          .json({
            success: false,
            message:
              "Operating system and version name are required."
          });
      }

      const data =
        await createOperatingSystemVersion({
          operatingSystemId:
            request.body.operatingSystemId,
          versionName:
            request.body.versionName,
          buildNumber:
            request.body.buildNumber,
          changedByUserId:
            getChangedByUserId(request)
        });

      return response
        .status(201)
        .json({
          success: true,
          data
        });
    } catch (error) {
      return sendError(
        response,
        error,
        "Failed to create the operating system version."
      );
    }
  }
);


router.put(
  "/assets/lookups/manufacturers/:manufacturerId",
  async (request, response) => {
    try {
      const data = await updateManufacturer({
        manufacturerId: request.params.manufacturerId,
        name: request.body.name,
        changedByUserId: getChangedByUserId(request)
      });

      return response.json({ success: true, data });
    } catch (error) {
      return sendError(response, error, "Failed to update the manufacturer.");
    }
  }
);

router.delete(
  "/assets/lookups/manufacturers/:manufacturerId",
  async (request, response) => {
    try {
      await deleteManufacturer(request.params.manufacturerId);
      return response.json({ success: true, message: "Manufacturer deleted successfully." });
    } catch (error) {
      return sendError(response, error, "Failed to delete the manufacturer.");
    }
  }
);

router.put(
  "/assets/lookups/models/:modelId",
  async (request, response) => {
    try {
      const data = await updateModel({
        modelId: request.params.modelId,
        manufacturerId: request.body.manufacturerId,
        name: request.body.name,
        changedByUserId: getChangedByUserId(request)
      });
      return response.json({ success: true, data });
    } catch (error) {
      return sendError(response, error, "Failed to update the model.");
    }
  }
);

router.delete(
  "/assets/lookups/models/:modelId",
  async (request, response) => {
    try {
      await deleteModel(request.params.modelId);
      return response.json({ success: true, message: "Model deleted successfully." });
    } catch (error) {
      return sendError(response, error, "Failed to delete the model.");
    }
  }
);

router.put(
  "/assets/lookups/operating-systems/:operatingSystemId",
  async (request, response) => {
    try {
      const data = await updateOperatingSystem({
        operatingSystemId: request.params.operatingSystemId,
        name: request.body.name,
        platform: request.body.platform,
        changedByUserId: getChangedByUserId(request)
      });
      return response.json({ success: true, data });
    } catch (error) {
      return sendError(response, error, "Failed to update the operating system.");
    }
  }
);

router.delete(
  "/assets/lookups/operating-systems/:operatingSystemId",
  async (request, response) => {
    try {
      await deleteOperatingSystem(request.params.operatingSystemId);
      return response.json({ success: true, message: "Operating system deleted successfully." });
    } catch (error) {
      return sendError(response, error, "Failed to delete the operating system.");
    }
  }
);

router.put(
  "/assets/lookups/operating-system-versions/:versionId",
  async (request, response) => {
    try {
      const data = await updateOperatingSystemVersion({
        versionId: request.params.versionId,
        operatingSystemId: request.body.operatingSystemId,
        versionName: request.body.versionName,
        buildNumber: request.body.buildNumber,
        changedByUserId: getChangedByUserId(request)
      });
      return response.json({ success: true, data });
    } catch (error) {
      return sendError(response, error, "Failed to update the operating system version.");
    }
  }
);

router.delete(
  "/assets/lookups/operating-system-versions/:versionId",
  async (request, response) => {
    try {
      await deleteOperatingSystemVersion(request.params.versionId);
      return response.json({ success: true, message: "Operating system version deleted successfully." });
    } catch (error) {
      return sendError(response, error, "Failed to delete the operating system version.");
    }
  }
);

export default router;
