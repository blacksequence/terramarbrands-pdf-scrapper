# Specify the base Docker image. You can read more about
# the available images at https://crawlee.dev/docs/guides/docker-images
# You can also use any other image from Docker Hub.
FROM apify/actor-node-playwright-chrome:24-1.65.2 AS builder

# Copy just the package manifests and npm config
# to speed up the build using Docker layer cache.
COPY --chown=myuser:myuser package*.json .npmrc Dockerfile ./

# Install all dependencies. Don't audit to speed up the installation.
RUN npm install --include=dev --audit=false

# Next, copy the source files using the user set
# in the base image.
COPY --chown=myuser:myuser . ./

# Install all dependencies and build the project.
RUN npm run build

# Create final image
FROM apify/actor-node-playwright-chrome:24-1.65.2

# Copy just the package manifests and npm config
# to speed up the build using Docker layer cache.
COPY --chown=myuser:myuser package*.json .npmrc ./

# Install NPM packages, skip optional and development dependencies to
# keep the image small. Avoid logging too much and print the dependency
# tree for debugging.
RUN npm --quiet set progress=false \
    && npm install --omit=dev --omit=optional --audit=false \
    && echo "Installed NPM packages:" \
    && (npm list --omit=dev --all || true) \
    && echo "Node.js version:" \
    && node --version \
    && echo "NPM version:" \
    && npm --version \
    && rm -r ~/.npm

# Copy built JS files from builder image
COPY --from=builder --chown=myuser:myuser /home/myuser/dist ./dist

# Next, copy the remaining files and directories with the source code.
COPY --chown=myuser:myuser . ./

# Run the image.
CMD ["node", "dist/main.js"]
