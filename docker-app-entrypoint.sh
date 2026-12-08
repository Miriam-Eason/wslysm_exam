#!/bin/sh
# 应用启动入口：若未显式提供 DATABASE_URL，则按 MYSQL_* 自动拼装
# （主机名固定为 compose 服务名 db）。这样部署时只需填数据库口令，无需手拼连接串。
set -e

: "${MYSQL_USER:?MYSQL_USER is required}"
: "${MYSQL_PASSWORD:?MYSQL_PASSWORD is required}"
: "${MYSQL_DATABASE:?MYSQL_DATABASE is required}"
: "${AUTH_SECRET:?AUTH_SECRET is required}"

: "${DATABASE_URL:=mysql://${MYSQL_USER}:${MYSQL_PASSWORD}@db:3306/${MYSQL_DATABASE}?connection_limit=${PRISMA_CONNECTION_LIMIT:-35}&pool_timeout=${PRISMA_POOL_TIMEOUT:-20}}"
export DATABASE_URL

exec node server.js
