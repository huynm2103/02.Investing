# Frontend Dockerfile - Nginx to serve static files
FROM nginx:alpine

# Copy static files to nginx html directory
COPY frontend/index.html /usr/share/nginx/html/
COPY frontend/styles.css /usr/share/nginx/html/
COPY frontend/app.js /usr/share/nginx/html/
COPY frontend/signals.js /usr/share/nginx/html/
COPY frontend/indicators.js /usr/share/nginx/html/
COPY frontend/dataService.js /usr/share/nginx/html/
COPY frontend/vn30stocks.js /usr/share/nginx/html/

# Copy custom nginx config
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf

# Expose port
EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
