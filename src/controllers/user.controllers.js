import {asyncHandler} from "../utils/asyncHandler.js"
import {ApiError} from "../utils/ApiError.js"
import {User} from "../models/user.models.js"
import { deleteFromCloudinary, uploadOnCloudinary } from "../utils/cloudinary.js"
import { ApiResponse } from "../utils/ApiResponse.js"
import  jwt  from "jsonwebtoken"


const generateAccessAndRefreshToken = async(userId)=>{
    try {
        const user = await User.findById(userId)
       // if(!user)
    
    
      const accessToken= user.generateAccessToken()
       const refreshToken =user.generateRefreshToken()
    
       user.refreshToken = refreshToken
       await user.save({validateBeforeSave : false})
       return {accessToken,refreshToken}
    } catch (error) {
        throw new ApiError (500 ,"Something went wrong while generating tokens") 
    }

}


const registerUser = asyncHandler(async (req, res)=>{
const {fullName , email , username , password} = req.body
//validation
if(
    [fullName , email , username , password].some((field)=> field?.trim() === "")
){
    throw new ApiError(400,"All fields are required")
}

const existedUser = await User.findOne({
    $or : [{username},{email}]
})

if(existedUser){
    throw new ApiError(409,"User with email or username already exists")
}
console.log(req.files)
// const avatarLocalPath = req.files?.avatar?.[0]?.path
const coverLocalPath = req.files?.coverImage?.[0]?.path

// if(!avatarLocalPath){
//     throw new ApiError(400,"Avatar is missing")
// }

//let coverImage =""
//const avatar = await uploadOnCloudinary(avatarLocalPath)
//if(coverLocalPath){
 //  coverImage = await uploadOnCloudinary(coverLocalPath)
//}

let avatar;
try {
    avatar = await uploadOnCloudinary(avatarLocalPath)
    console.log("uploaded avatar",avatar)
} catch (error) {
    console.log("error uploading avatar",)
    throw new ApiError(400,"Failed to upload avatar")
    
}

let coverImage;
try {
    avatar = await uploadOnCloudinary(coverLocalPath)
    console.log("uploaded coverImage",coverImage)
} catch (error) {
    console.log("error uploading coverImage",)
    throw new ApiError(400,"Failed to upload coverImage")
}

try {
    const user =await User.create({
        fullName ,
        coverImage : coverImage?.url || "",
        email,
        password,
        username : username.toLowerCase()
    })
    
      const createdUser = await User.findById(user._id).select(
        "-password -refreshToken"
      )
    
      if(!createdUser){
        throw new ApiError(500,"Something went wrong while registering")
      }
    
      return res
      .status(201)
      .json(new ApiResponse(200,createdUser,"User Registered Succesfully"))
} 
catch (error) {
    console.log("user creation failed and avatar and cover deleted")
    if(avatar){
        await deleteFromCloudinary(avatar.public_id)
    }
    if(coverImage){
        await deleteFromCloudinary(coverImage.public_id)
    }
    throw new ApiError(500,"Something went wrong while registering a user and images were deleted")
}
})

const loginUser = asyncHandler(async(req,res) =>{
// get data from body
const {email ,username , password} = req.body

//validation
if(!email){
    throw new ApiError (400 ,"Email required")
}
const user = await User.findOne({
    $or : [{username},{email}]
})

if(!user){
    throw new ApiError(404,"User not found")
}

//validate password
const isPasswordValid = await user.isPasswordCorrect(password)
if(!isPasswordValid){
    throw new ApiError(401,"Invalid Credentials")
}

const {accessToken , refreshToken} = await generateAccessAndRefreshToken(user._id)

const loggedInUser = await User.findById(user._id)
.select("-password -refreshToken")

const options = {
    httpOnly : true,
    secure : process.env.NODE_ENV === "production"
}

return res
.status(200)
.cookie("accessToken",accessToken,options)
.cookie("refreshToken",refreshToken,options)
.json(new ApiResponse(
    200,
    {user : loggedInUser , accessToken, refreshToken},
    "User logged in succesfully"))
})
const refreshAccessToken = asyncHandler(async (req,res) =>{
    const incomingRefreshToken = req.cookies.refreshToken || req.body.refreshToken

    if(!refreshToken){
        throw new ApiError(401,"Refresh Token is required") 
    }

    try {
         const decodeToken =jwt.verify(
            incomingRefreshToken,
            process.env.REFRESH_TOKEN_SECRET
        )
        
        const user = await User.findById(decodeToken?._id)
        if(!user){
            throw new ApiError(401,"Invalid refresh token")

        }

        if(incomingRefreshToken !== user?.refreshToken){
            throw new ApiError(401,"Invalid refresh token")
        }
        const options = {
            httpOnly : true ,
            secure : process.env.NODE_ENV === "production"
        }
        const {accessToken , refreshToken : newRefreshToken} = 
        await generateAccessAndRefreshToken(user._id)

        return res
        .status(200)
        .cookie("accessToken",accessToken,options)
        .cookie("refreshToken",newRefreshToken,options)
        .json(
            new ApiResponse(
                200,
                {accessToken,
                refreshToken:newRefreshToken
                },
                "Access Token refreshed succesflly"
            )
        )
    } catch (error) {
       throw new ApiError(400,"Something went wrong while refreshing access token ")

    }

})

const logoutUser = asyncHandler(async (req,res) =>{
    
})


export {
    registerUser,
    loginUser,
    refreshAccessToken
}