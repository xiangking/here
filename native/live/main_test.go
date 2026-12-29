package main

import (
	"encoding/json"
	"testing"

	pb "github.com/jwwsjlm/douyinlive-proto/generated/new_douyin"
	"google.golang.org/protobuf/proto"
)

func TestRoomEvents(t *testing.T) {
	user := &pb.Webcast_Data_User{Id: 9123456789123456789, Nickname: "小鱼", Signature: "private"}
	common := &pb.Webcast_Im_Common{MsgId: 9123456789123456790}
	gift := &pb.Webcast_Data_GiftStruct{Name: "小花"}
	for _, test := range []struct {
		method string
		input  proto.Message
		want   string
	}{
		{"WebcastChatMessage", &pb.Webcast_Im_ChatMessage{User: user, Content: "你好"},
			`{"method":"WebcastChatMessage","user":{"nickname":"小鱼","id":"9123456789123456789"},"content":"你好"}`},
		{"WebcastMemberMessage", &pb.Webcast_Im_MemberMessage{User: user},
			`{"method":"WebcastMemberMessage","user":{"nickname":"小鱼","id":"9123456789123456789"}}`},
		{"WebcastGiftMessage", &pb.Webcast_Im_GiftMessage{User: user, Gift: gift, GroupId: 9123456789123456791, Common: common},
			`{"method":"WebcastGiftMessage","user":{"nickname":"小鱼","id":"9123456789123456789"},"gift":{"name":"小花"},"groupId":"9123456789123456791","msgId":"9123456789123456790"}`},
		{"WebcastLightGiftMessage", &pb.Webcast_Im_LightGiftMessage{GiftStruct: gift, Common: common},
			`{"method":"WebcastLightGiftMessage","gift":{"name":"小花"},"msgId":"9123456789123456790"}`},
	} {
		t.Run(test.method, func(t *testing.T) {
			input, err := proto.Marshal(test.input)
			if err != nil {
				t.Fatal(err)
			}
			actual, err := json.Marshal(decode(test.method, input))
			if err != nil || string(actual) != test.want {
				t.Fatalf("unexpected event: %s (%v)", actual, err)
			}
			if decode(test.method, []byte{0xff}) != nil {
				t.Fatal("accepted malformed event")
			}
		})
	}
}

func TestIgnoreOtherEvents(t *testing.T) {
	if decode("WebcastLikeMessage", nil) != nil || decode("WebcastChatMessage", nil) != nil {
		t.Fatal("unexpected empty chat or like")
	}
}
