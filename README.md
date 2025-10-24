
# nextPayroll MVP (Full-Stack)

Minimal working web app for your flow:
- Upload employees (with `employee_type`), auto-groups by type + manual groups
- Create templates (Basic/HRA/PF)
- Assign templates to groups or individuals
- Enter Present Days only → Compute → Export Excel

## Run locally
Terminal 1:
```bash
cd backend
npm install
npm start
```

Terminal 2:
```bash
cd frontend
npm install
npm run dev
```

Open: http://localhost:5173

## Notes
- Data is stored in JSON files under `backend/data/`.
- Excel export uses `exceljs` and downloads a `payroll.xlsx` file.
- Time constraints: toggle in **Settings**; when ON, components with a time window (if set) are respected.
- CSV import expected headers: `emp_id,name,employee_type,doj,dept,designation,base_pay,group_name`
