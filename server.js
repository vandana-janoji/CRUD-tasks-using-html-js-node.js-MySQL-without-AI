const express=require("express");
const Mysql=require("Mysql2");
const cors=require("constants");

const app=express();
app.use(express.json());
app.use(cors());

const db=Mysql.createConnection({
    host:"localhost",
    user:"root",
    password:"",
    database:"CRUD tasks"
});
db.connect((error)=>{
    if(error)throw error;
    console.log("connected to mysql");
});
 
app.post("/register",(req,res)=>{
    const {firstName,lastName,emailId,password}=req.body;
    const sql="INSERT INTO users(firstName,lastName,emailId,password) VALUES(FisrtName,LastName,emailId,password)";
    db.query(inssql),[firstName,lastName,emailId,password],(err,result)=>{
        if(err) {
            res.json({message:"user registered successfully"});
            console.error(err);
            return result.json({message:"database error"});
        }
    }
        
});

app.listen(3000,()=>{
    console.log("Server running on http://localhost:3000");
})