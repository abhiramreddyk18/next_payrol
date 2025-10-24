
# nextPayroll Backend — MongoDB Edition

This replaces the JSON-file backend with MongoDB + Mongoose.
It is **API compatible** with the previous frontend.

## Quick start

1) Set up MongoDB and set `MONGO_URI` in a `.env` file at the backend root:
```
MONGO_URI=mongodb://localhost:27017/nextpayroll
PORT=5000
```

2) Install & run:
```bash
npm install
npm start
```

Backend runs on http://localhost:5000

## Collections
- **employees**: emp_id, name, employee_type, doj, dept, designation, base_pay, manualGroups[], templateId
- **manualgroups**: name, memberEmpIds[], templateId
- **templates**: id (t_uuid), name, components[], createdAt
- **settings**: single doc with key='main' (timeConstraintsEnabled, typeGroupTemplates, perEmployeeTemplates)

## Key endpoints (same as before)
- `GET /api/health`
- `GET /api/settings` · `POST /api/settings`
- `GET /api/employees?type=...` or `?manualGroupId=...` · `POST /api/employees` · `POST /api/employees/import`
- `GET /api/groups` · `POST /api/groups/manual` · `POST /api/groups/manual/:groupId/add-members` · `DELETE /api/groups/manual/:groupId/members/:empId`
- `POST /api/groups/manual/:groupId/assign-template` · `POST /api/groups/type/:type/assign-template`
- `GET /api/templates` · `POST /api/templates`
- `POST /api/employees/:empId/assign-template`
- `POST /api/run/compute` · `POST /api/run/export`

## Notes
- This backend expects the same frontend you already have. Vite dev server proxies `/api` to `http://localhost:5000`.
- For production, set `MONGO_URI` to your managed cluster (MongoDB Atlas or self-hosted).
