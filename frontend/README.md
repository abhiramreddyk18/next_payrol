
# nextPayroll Frontend (Vite + React)

## Run
```bash
cd frontend
npm install
npm run dev
```
Dev server: http://localhost:5173 (proxies `/api` → http://localhost:5000)

## Pages
- **Employees**: upload CSV (emp_id,name,employee_type,doj,dept,designation,base_pay,group_name)
- **Groups**: view Type groups (auto) & Manual groups; assign templates
- **Templates**: create salary package (Basic/HRA/PF sample provided)
- **Run Payroll**: pick a group, enter Present Days, Compute, Export Excel
- **Settings**: toggle time constraints (effective From/To on components)
