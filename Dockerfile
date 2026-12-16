FROM php:8.5-cli

WORKDIR /app

COPY . .

RUN php database/setup.php

ENV PORT=10000
EXPOSE 10000

CMD ["sh", "-c", "php -S 0.0.0.0:${PORT:-10000} router.php"]
