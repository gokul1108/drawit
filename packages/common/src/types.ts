import {email, z} from "zod";

export const CreateuserSchema = z.object({
    email:z.email(),
    password:z.string(),
    name:z.string()
});

export const CreateSigninSchema = z.object({
    email:z.email(),
    password:z.string()
})

export const CreateRoomSChema = z.object({
    roomName:z.string().min(3).max(10)
})

export type UserType = z.infer<typeof CreateuserSchema>;
export type SignInType = z.infer<typeof CreateSigninSchema>;
export type RoomType = z.infer<typeof CreateRoomSChema>;
