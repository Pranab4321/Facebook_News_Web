# ImageKit thumbnail uploads

The backend uses `@imagekit/nodejs` 7.15.0 and `client.files.upload()`. Only the returned ImageKit URL is saved to MongoDB.

Configure these values in `server/.env` locally and in your backend host's environment settings after deployment:

- `IMAGEKIT_PUBLIC_KEY`: ImageKit dashboard → Developer options → API keys. This server upload flow does not expose it to the browser.
- `IMAGEKIT_PRIVATE_KEY`: The private key in the same dashboard section. It is used by the backend and must remain secret.
- `IMAGEKIT_URL_ENDPOINT`: ImageKit dashboard → URL endpoints, commonly `https://ik.imagekit.io/your_imagekit_id`.

Uploads accept JPEG, PNG, and WebP up to 4 MB. The backend checks the declared MIME type and the file signature. ImageKit uploads use the existing admin authentication. Uploaded images are not automatically deleted from ImageKit when a headline thumbnail is cleared or replaced.
