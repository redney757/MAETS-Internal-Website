//..................................IMPORTS..............................................//
import express from "express" // Import Express framework 
import session from "express-session"; // Import session management middleware
import {
  getFAQs,
  createFAQ,
  updateFAQ,
  deleteFAQ,
  createFAQCategory,
  updateFAQCategory,
  deleteFAQCategory,
  createFAQStep,
  updateFAQStep,
  deleteFAQStep,
  createFAQStepImage,
  updateFAQStepImage,
  deleteFAQStepImage,
  getFAQStepImage
} from "../Database/Queries/FAQ.js"; //SEE Backend/Database/Queries/FAQ.js for details
import multer from "multer"; // Import multer for handling file uploads
import { requirePermission } from "../Auth/requirePermission.js";



//Create a new router instance
const router = express.Router();

//Export the router instance for use in other parts of the application
export default router;

//Create route for handling GET requests to the root path ("/") of the FAQ route. This route retrieves FAQs from the database and sends them as a JSON response. If an error occurs during the retrieval process, it logs the error and sends a 500 status code with an error message.
/**
 * @route GET /faq
 * @desc Retrieve FAQs from the database
 * @param {Object} req - The request object
 * @param {Object} res - The response object
 * @access Public 
 * @returns {Object} JSON object containing the FAQs
 * Pseudo code:
 * 1. Define a GET route for the root path ("/") of the FAQ route.
 * 2. Use an asynchronous function to handle the request and response.
 * 3. Inside the function, call the getFAQs() function to retrieve FAQs from the database.
 * 4. If successful, send the retrieved data as a JSON response.
 * 5. If an error occurs, log the error and send a 500 status code with an error message.
 */
router.route("/").get( async (req, res) => {
  try {
    const data = await getFAQs();
    res.json(data);
  } catch (err) {
    console.error("FAQ load failed:", err);
    res.status(500).json({ message: "Failed to load FAQs", error: err.message });
  }
});
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      return cb(new Error("Only image uploads allowed"));
    }
    cb(null, true);
  }
});
/**
 * @route POST /faq
 * @desc Create a new FAQ entry in the database
 * @access Public
 * @param {number} categoryId - The ID of the category for the FAQ
 * @param {string} question - The question for the FAQ
 * @param {string} [answer] - The answer for the FAQ (optional)
 * @param {string} [createdBy] - The user who created the FAQ (optional, defaults to "SYSTEM")
 * @returns {Object} JSON object containing the created FAQ entry
 * Pseudo code:
 * 1. Define a POST route for the root path ("/") of the FAQ route.
 * 2. Use an asynchronous function to handle the request and response.
 * 3. Inside the function, extract categoryId, question, answer, and createdBy from req.body.
 * 4. Validate that categoryId and question are provided; if not, send a 400 status code with an error message.
 * 5. Call the createFAQ() function with the provided data to create a new FAQ entry in the database.
 * 6. If successful, send a 201 status code with the created FAQ entry as a JSON response.
 * 7. If an error occurs, log the error and send a 500 status code with an error message.
 */
router.route("/").post( requirePermission("int.faq.edit"), async (req, res) => {
  try {
    const { categoryId, question, answer, createdBy } = req.body;

    if (!categoryId || !question?.trim()) {
      return res.status(400).json({
        message: "Category and question are required"
      });
    }

    const created = await createFAQ({
      categoryId: Number(categoryId),
      question: question.trim(),
      answer: answer?.trim() || null,
      createdBy: createdBy || "SYSTEM"
    });

    res.status(201).json(created);
  } catch (err) {
    console.error("FAQ create failed:", err);
    res.status(500).json({ message: "Create failed", error: err.message });
  }
});
//Create route for handling PUT requests to the "/:id" path of the FAQ route. This route updates an existing FAQ entry in the database based on the provided ID. It validates the input data and sends a JSON response indicating the success or failure of the update operation.
/**
 * @route PUT /faq/:id
 * @desc Update an existing FAQ entry in the database
 * @access Public
 * @param {number} id - The ID of the FAQ entry to update (from URL parameter)
 * @param {string} [question] - The updated question for the FAQ (optional)
 * @param {string} [answer] - The updated answer for the FAQ (optional)
 * @param {number} [categoryId] - The updated category ID for the FAQ (optional)
 * @param {string} [changedBy] - The user who made the change (optional, defaults to "SYSTEM")
 * @returns {Object} JSON object containing a message and the result of the update operation
 * Pseudo code:
 * 1. Define a PUT route for the "/:id" path of the FAQ route.
 * 2. Use an asynchronous function to handle the request and response.
 * 3. Inside the function, extract question, answer, categoryId, and changedBy from req.body.
 * 4. Validate that categoryId and question are provided; if not, send a 400 status code with an error message.
 * 5. Call the updateFAQ() function with the provided data to update the existing FAQ entry in the database.
 * 6. If successful, send a JSON response with a message and the result of the update operation.
 * 7. If an error occurs, log the error and send a 500 status code with an error message.
 */
router.route("/:id").put( requirePermission("int.faq.edit"), async (req, res) => {
  try {
    const { question, answer, categoryId, changedBy } = req.body;

    if (!categoryId || !question?.trim()) {
      return res.status(400).json({
        message: "Category and question are required"
      });
    }

    const result = await updateFAQ({
      id: Number(req.params.id),
      question: question.trim(),
      answer: answer?.trim() || null,
      categoryId: Number(categoryId),
      changedBy: changedBy || "SYSTEM"
    });

    res.json({ message: "FAQ updated", result });
  } catch (err) {
    console.error("FAQ update failed:", err);
    res.status(500).json({ message: "Update failed", error: err.message });
  }
});
/**
 * @route DELETE /faq/:id
 * @desc Delete an existing FAQ entry from the database
 * @access Public
 * @param {number} id - The ID of the FAQ entry to delete (from URL parameter)
 * @param {string} [changedBy] - The user who made the change (optional, defaults to "SYSTEM")
 * @returns {Object} JSON object containing a message indicating the success or failure of the delete operation
 * Pseudo code:
 * 1. Define a DELETE route for the "/:id" path of the FAQ route.
 * 2. Use an asynchronous function to handle the request and response.
 * 3. Inside the function, extract changedBy from req.body.
 * 4. Call the deleteFAQ() function with the provided ID and changedBy to delete the existing FAQ entry from the database.
 * 5. If no rows were affected (i.e., the FAQ entry was not found), send a 404 status code with an error message. 
 */
router.route("/:id").delete( requirePermission("int.faq.edit"), async (req, res) => {
  try {
    const { changedBy } = req.body;

    const rows = await deleteFAQ(
      Number(req.params.id),
      changedBy || "SYSTEM"
    );

    if (!rows) {
      return res.status(404).json({ message: "FAQ not found" });
    }

    res.json({ message: "FAQ deleted" });
  } catch (err) {
    console.error("FAQ delete failed:", err);
    res.status(500).json({ message: "Delete failed", error: err.message });
  }
});

/**
 * @route POST /faq/categories
 * @desc Create a new FAQ category in the database
 * @access Public
 * @param {string} name - The name of the FAQ category
 * @param {string} [description] - The description of the FAQ category (optional)
 * @param {string} [changedBy] - The user who made the change (optional, defaults to "SYSTEM")
 * @returns {Object} JSON object containing the created FAQ category
 * Pseudo code:
 * 1. Define a POST route for the "/categories" path of the FAQ route.
 * 2. Use an asynchronous function to handle the request and response.
 * 3. Inside the function, extract name, description, and changedBy from req.body.
 * 4. Validate that name is provided; if not, send a 400 status code with an error message.
 * 5. Call the createFAQCategory() function with the provided data to create a new FAQ category in the database.
 * 6. If successful, send a 201 status code with the created category.
 * 7. If an error occurs, log the error and send a 500 status code with an error message.
 */
router.route("/categories").post( requirePermission("int.faq.edit"), async (req, res) => {
  try {
    const { name, description, changedBy } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({
        message: "Category name is required"
      });
    }

    const created = await createFAQCategory({
      name: name.trim(),
      description: description?.trim() || null,
      changedBy: changedBy || "SYSTEM"
    });

    res.status(201).json(created);
  } catch (err) {
    console.error("FAQ category create failed:", err);
    res.status(500).json({
      message: "Category create failed",
      error: err.message
    });
  }
});
/**
 * @route PUT /faq/categories/:id
 * @desc Update an existing FAQ category in the database
 * @access Public
 * @param {number} id - The ID of the FAQ category to update (from URL parameter)
 * @param {string} name - The updated name of the FAQ category
 * @param {string} [description] - The updated description of the FAQ category (optional)
 * @param {number} [sortOrder] - The updated sort order of the FAQ category (optional)
 * @param {string} [changedBy] - The user who made the change (optional, defaults to "SYSTEM")
 * @returns {Object} JSON object containing a message and the result of the update operation
 * Pseudo code:
 * 1. Define a PUT route for the "/categories/:id" path of the FAQ route.
 * 2. Use an asynchronous function to handle the request and response.
 * 3. Inside the function, extract name, description, sortOrder, and changedBy from req.body.
 * 4. Validate that name is provided; if not, send a 400 status code with an error message.
 * 5. Call the updateFAQCategory() function with the provided data to update the existing FAQ category in the database.
 * 6. If successful, send a JSON response with a message and the result of the update operation.
 * 7. If an error occurs, log the error and send a 500 status code with an error message.
 */
router.route("/categories/:id").put( requirePermission("int.faq.edit"), async (req, res) => {
  try {
    const { name, description, sortOrder, changedBy } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({
        message: "Category name is required"
      });
    }

    const result = await updateFAQCategory({
      id: Number(req.params.id),
      name: name.trim(),
      description: description?.trim() || null,
      sortOrder: Number(sortOrder || 0),
      changedBy: changedBy || "SYSTEM"
    });

    res.json({ message: "Category updated", result });
  } catch (err) {
    console.error("FAQ category update failed:", err);
    res.status(500).json({
      message: "Category update failed",
      error: err.message
    });
  }
});
/**
 * @route DELETE /faq/categories/:id
 * @desc Delete an existing FAQ category from the database
 * @access Public
 * @param {number} id - The ID of the FAQ category to delete (from URL parameter)
 * @param {string} [changedBy] - The user who made the change (optional, defaults to "SYSTEM")
 * @returns {Object} JSON object containing a message indicating the success or failure of the delete operation
 * Pseudo code:
 * 1. Define a DELETE route for the "/categories/:id" path of the FAQ route.
 * 2. Use an asynchronous function to handle the request and response.
 * 3. Inside the function, extract changedBy from req.body.
 * 4. Call the deleteFAQCategory() function with the provided ID and changedBy to delete the existing FAQ category from the database.
 * 5. If no rows were affected (i.e., the FAQ category was not found), send a 404 status code with an error message.
 * 6. If successful, send a JSON response with a message indicating the category was deleted.
 * 7. If an error occurs, log the error and send a 500 status code with an error message.
 */
router.route("/categories/:id").delete( requirePermission("int.faq.edit"), async (req, res) => {
  try {
    const { changedBy } = req.body;

    const rows = await deleteFAQCategory(
      Number(req.params.id),
      changedBy || "SYSTEM"
    );

    if (!rows) {
      return res.status(404).json({ message: "Category not found" });
    }

    res.json({ message: "Category deleted" });
  } catch (err) {
    console.error("FAQ category delete failed:", err);
    res.status(500).json({
      message: "Category delete failed",
      error: err.message
    });
  }
});

/**
 * @route POST /faq/:faqId/steps
 * @desc Create a new step for a specific FAQ entry in the database
 * @access Public
 * @param {number} faqId - The ID of the FAQ entry to which the step belongs (from URL parameter)
 * @param {number} stepNumber - The number of the step
 * @param {string} [stepTitle] - The title of the step (optional)
 * @param {string} stepBody - The body/content of the step
 * @param {string} [changedBy] - The user who made the change (optional, defaults to "SYSTEM")
 * @returns {Object} JSON object containing the created FAQ step
 * Pseudo code:
 * 1. Define a POST route for the "/:faqId/steps" path of the FAQ route.
 * 2. Use an asynchronous function to handle the request and response.
 * 3. Inside the function, extract stepNumber, stepTitle, stepBody, and changedBy from req.body.
 * 4. Validate that stepNumber and stepBody are provided; if not, send a 400 status code with an error message.
 * 5. Call the createFAQStep() function with the provided data to create a new step for the specific FAQ entry in the database.
 * 6. If successful, send a 201 status code with the created step as a JSON response.
 * 7. If an error occurs, log the error and send a 500 status code with an error message.
 */
router.route("/:faqId/steps").post( requirePermission("int.faq.edit"), async (req, res) => {
  try {
    const { stepNumber, stepTitle, stepBody, changedBy } = req.body;

    if (!stepNumber || !stepBody?.trim()) {
      return res.status(400).json({
        message: "Step number and step body are required"
      });
    }

    const created = await createFAQStep({
      faqId: Number(req.params.faqId),
      stepNumber: Number(stepNumber),
      stepTitle: stepTitle?.trim() || null,
      stepBody: stepBody.trim(),
      changedBy: changedBy || "SYSTEM"
    });

    res.status(201).json(created);
  } catch (err) {
    console.error("FAQ step create failed:", err);
    res.status(500).json({
      message: "Step create failed",
      error: err.message
    });
  }
});
/**
 * @route PUT /faq/steps/:stepId
 * @desc Update an existing step for a specific FAQ entry in the database
 * @access Public
 * @param {number} stepId - The ID of the FAQ step to update (from URL parameter)
 * @param {number} stepNumber - The updated number of the step
 * @param {string} [stepTitle] - The updated title of the step (optional)
 * @param {string} stepBody - The updated body/content of the step
 * @param {string} [changedBy] - The user who made the change (optional, defaults to "SYSTEM")
 * @returns {Object} JSON object containing a message and the result of the update operation
 * Pseudo code:
 * 1. Define a PUT route for the "/steps/:stepId" path of the FAQ route.
 * 2. Use an asynchronous function to handle the request and response.
 * 3. Inside the function, extract stepNumber, stepTitle, stepBody, and changedBy from req.body.
 * 4. Validate that stepNumber and stepBody are provided; if not, send a 400 status code with an error message.
 * 5. Call the updateFAQStep() function with the provided data to update the existing step for the specific FAQ entry in the database.
 * 6. If successful, send a JSON response with a message and the result of the update operation.
 * 7. If an error occurs, log the error and send a 500 status code with an error message.
 */
router.route("/steps/:stepId").put( requirePermission("int.faq.edit"), async (req, res) => {
  try {
    const { stepNumber, stepTitle, stepBody, changedBy } = req.body;

    if (!stepNumber || !stepBody?.trim()) {
      return res.status(400).json({
        message: "Step number and step body are required"
      });
    }

    const result = await updateFAQStep({
      id: Number(req.params.stepId),
      stepNumber: Number(stepNumber),
      stepTitle: stepTitle?.trim() || null,
      stepBody: stepBody.trim(),
      changedBy: changedBy || "SYSTEM"
    });

    res.json({ message: "Step updated", result });
  } catch (err) {
    console.error("FAQ step update failed:", err);
    res.status(500).json({
      message: "Step update failed",
      error: err.message
    });
  }
});
/**
 * @route DELETE /faq/steps/:stepId
 * @desc Delete an existing step for a specific FAQ entry from the database
 * @access Public
 * @param {number} stepId - The ID of the FAQ step to delete (from URL parameter)
 * @param {string} [changedBy] - The user who made the change (optional, defaults to "SYSTEM")
 * @returns {Object} JSON object containing a message indicating the success or failure of the delete operation
 * Pseudo code:
 * 1. Define a DELETE route for the "/steps/:stepId" path of the FAQ route.
 * 2. Use an asynchronous function to handle the request and response.
 * 3. Inside the function, extract changedBy from req.body.
 * 4. Call the deleteFAQStep() function with the provided ID and changedBy to delete the existing step for the specific FAQ entry from the database.
 * 5. If no rows were affected (i.e., the FAQ step was not found), send a 404 status code with an error message.
 * 6. If successful, send a JSON response with a message indicating the step was deleted.
 * 7. If an error occurs, log the error and send a 500 status code with an error message.
 */
router.route("/steps/:stepId").delete( requirePermission("int.faq.edit"), async (req, res) => {
  try {
    const { changedBy } = req.body;

    const rows = await deleteFAQStep(
      Number(req.params.stepId),
      changedBy || "SYSTEM"
    );

    if (!rows) {
      return res.status(404).json({ message: "Step not found" });
    }

    res.json({ message: "Step deleted" });
  } catch (err) {
    console.error("FAQ step delete failed:", err);
    res.status(500).json({
      message: "Step delete failed",
      error: err.message
    });
  }
});

/**
 * @route POST /faq/steps/:stepId/images
 * @desc Create a new image for a specific FAQ step in the database
 * @access Public
 * @param {number} stepId - The ID of the FAQ step to which the image belongs (from URL parameter)
 * @param {string} [imageUrl] - The URL of the image (optional if an image file is uploaded)
 * @param {file} [image] - The uploaded image file (optional if an image URL is provided)
 * @param {string} [caption] - The caption for the image (optional)
 * @param {string} [uploadedBy] - The user who uploaded the image (optional, defaults to "SYSTEM")
 * @returns {Object} JSON object containing the created FAQ step image
 * Pseudo code:
 * 1. Define a POST route for the "/steps/:stepId/images" path of the FAQ route.
 * 2. Use multer middleware to handle file uploads, allowing either an image URL or an uploaded image file.
 * 3. Use an asynchronous function to handle the request and response.
 * 4. Inside the function, extract imageUrl, caption, and uploadedBy from req.body.
 * 5. Validate that either imageUrl or an uploaded image file is provided; if not, send a 400 status code with an error message.
 * 6. Call the createFAQStepImage() function with the provided data to create a new image for the specific FAQ step in the database.
 * 7. If successful, send a 201 status code with the created image as a JSON response.
 * 8. If an error occurs, log the error and send a 500 status code with an error message.
 */
router.route("/steps/:stepId/images").post( requirePermission("int.faq.edit"), upload.single("image"), async (req, res) => {
  try {
    const { imageUrl, caption, uploadedBy } = req.body;

    if (!imageUrl && !req.file) {
      return res.status(400).json({
        message: "Either image URL or uploaded image file is required"
      });
    }

    const created = await createFAQStepImage({
      stepId: Number(req.params.stepId),
      imageUrl: imageUrl?.trim() || null,
      file: req.file || null,
      caption: caption?.trim() || null,
      uploadedBy: uploadedBy || "SYSTEM"
    });

    res.status(201).json(created);
  } catch (err) {
    console.error("FAQ step image create failed:", err);
    res.status(500).json({
      message: "Image create failed",
      error: err.message
    });
  }
});
/**
 * @route PUT /faq/step-images/:imageId
 * @desc Update an existing image for a specific FAQ step in the database
 * @access Public
 * @param {number} imageId - The ID of the FAQ step image to update (from URL parameter)
 * @param {string} [imageUrl] - The updated URL of the image (optional if an image file is uploaded)
 * @param {file} [image] - The updated uploaded image file (optional if an image URL is provided)
 * @param {string} [caption] - The updated caption for the image (optional)
 * @param {string} [changedBy] - The user who made the change (optional, defaults to "SYSTEM")
 * @returns {Object} JSON object containing a message and the result of the update operation
 * Pseudo code:
 * 1. Define a PUT route for the "/step-images/:imageId" path of the FAQ route.
 * 2. Use multer middleware to handle file uploads, allowing either an updated image URL or an uploaded image file.
 * 3. Use an asynchronous function to handle the  request and response.
 * 4. Inside the function, extract imageUrl, caption, and changedBy from req.body.
 * 5. Call the updateFAQStepImage() function with the provided data to update the existing image for the specific FAQ step in the database.
 * 6. If successful, send a JSON response with a message and the result of the update operation.
 * 7. If an error occurs, log the error and send a 500 status code with an error message.
 */
router.route("/step-images/:imageId").put( requirePermission("int.faq.edit"), upload.single("image"), async (req, res) => {
  try {
    const { imageUrl, caption, changedBy } = req.body;

    const result = await updateFAQStepImage({
      id: Number(req.params.imageId),
      imageUrl: imageUrl?.trim() || null,
      file: req.file || null,
      caption: caption?.trim() || null,
      changedBy: changedBy || "SYSTEM"
    });

    res.json({ message: "Image updated", result });
  } catch (err) {
    console.error("FAQ step image update failed:", err);
    res.status(500).json({
      message: "Image update failed",
      error: err.message
    });
  }
});
/**
 * @route DELETE /faq/step-images/:imageId
 * @desc Delete an existing image for a specific FAQ step from the database
 * @access Public
 * @param {number} imageId - The ID of the FAQ step image to delete (from URL parameter)
 * @param {string} [changedBy] - The user who made the change (optional, defaults to "SYSTEM")
 * @returns {Object} JSON object containing a message indicating the success or failure of the delete operation
 * Pseudo code:
 * 1. Define a DELETE route for the "/step-images/:imageId" path of the FAQ route.
 * 2. Use an asynchronous function to handle the request and response.
 * 3. Inside the function, extract changedBy from req.body.
 * 4. Call the deleteFAQStepImage() function with the provided ID and changedBy to delete the existing image for the specific FAQ step from the database.
 * 5. If no rows were affected (i.e., the FAQ step image was not found), send a 404 status code with an error message.
 * 6. If successful, send a JSON response with a message indicating the image was deleted.
 * 7. If an error occurs, log the error and send a 500 status code with an error message.
 */
router.route("/step-images/:imageId").delete( requirePermission("int.faq.edit"), async (req, res) => {
  try {
    const { changedBy } = req.body;

    const rows = await deleteFAQStepImage(
      Number(req.params.imageId),
      changedBy || "SYSTEM"
    );

    if (!rows) {
      return res.status(404).json({ message: "Image not found" });
    }

    res.json({ message: "Image deleted" });
  } catch (err) {
    console.error("FAQ step image delete failed:", err);
    res.status(500).json({
      message: "Image delete failed",
      error: err.message
    });
  }
});
/**
 * @route GET /faq/step-images/:imageId/image
 * @desc Retrieve the image data for a specific FAQ step image
 * @access Public
 * @param {number} imageId - The ID of the FAQ step image to retrieve (from URL parameter)
 * @returns {Object} The image data for the specified FAQ step image
 * Pseudo code:
 * 1. Define a GET route for the "/step-images/:imageId/image" path of the FAQ route.
 * 2. Use an asynchronous function to handle the request and response.
 * 3. Inside the function, call the getFAQStepImage() function with the provided imageId to retrieve the image data from the database.
 * 4. If no image data is found, send a 404 status code with an error message.
 * 5. If successful, set the appropriate Content-Type and Cache-Control headers, and send the image data as the response.
 * 6. If an error occurs, log the error and send a 500 status code with an error message.
 */
router.route("/step-images/:imageId/image").get( async (req, res) => {
  try {
    const image = await getFAQStepImage(Number(req.params.imageId));

    if (!image?.IMAGE_DATA) {
      return res.status(404).send("No image found");
    }

    res.setHeader("Content-Type", image.IMAGE_MIME_TYPE || "image/png");
    res.setHeader("Cache-Control", "private, max-age=86400");
    res.end(image.IMAGE_DATA);
  } catch (err) {
    console.error("FAQ image load failed:", err);
    res.status(500).send("Failed to load image");
  }
});