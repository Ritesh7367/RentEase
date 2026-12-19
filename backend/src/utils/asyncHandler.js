
const asyncHandler = (requestHandler) => {

    return (req, res, next) => {

        Promise.resolve()
            .then(() => requestHandler(req, res, next))
            .catch(next);
    };
};

export { asyncHandler };


// const asyncHandler=(requestHandler)=>{
//     return (req,res,next)=>{Promise.resolve(requestHandler(req,res,next)).catch((error)=>next(error)
//     )}
// }   


// export {asyncHandler}


// const asyncHandler=(fn)=> async (req,res,next)=>{
//     try {
//         await fn(res,res,next)
//     } catch (error) {
//         res.status(error.code||500).json({
//             success:false,
//             message:error.message
//         })
//     }
// }